import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getExternalSupabaseAdmin } from "@/integrations/supabase/external-admin.server";
import { getCanonicalProductPricing, generateOrderRef } from "../server/orders.server";
import { fetchDeliveryFeeTND } from "@/lib/settings.server";
// Resend order emails disabled for now.
// import { sendOrderEmails } from "../server/notifications.server";
import { sendCheckoutSuccessEmail } from "../server/notifications.server";
import {
  findActiveDiscountByCode,
  findActivePublicDiscount,
} from "@/lib/discounts.server";
import { calculateDiscountAmount, normalizePromoCode } from "@/lib/discounts";
import { enforcePublicSubmissionRateLimit } from "@/server/public-submission-rate-limit.server";
import { sendAdminOrderPush } from "@/lib/admin-order-push.server";
import { sendMetaPurchaseEvent } from "@/server/meta-conversions.server";

const orderEmailDeduplicationWindowMs = 15_000;
const recentOrderEmailRequests = new Map<
  string,
  {
    orderRef: string;
    purchaseEventId: string;
    total: number;
    hasPreOrderItems: boolean;
    createdAt: number;
  }
>();

function getOrderEmailDeduplicationKey(
  data: {
    email: string;
    phone: string;
    items: Array<{ slug: string; qty: number; supportQty?: number }>;
  },
  total: number,
): string {
  const itemKey = data.items
    .map((item) => `${item.slug}:${item.qty}:${item.supportQty}`)
    .join("|");
  return `${data.email.toLowerCase()}:${data.phone}:${itemKey}:${total}`;
}

const orderSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().min(4).max(40),
  city: z.string().trim().min(1).max(120),
  address: z.string().trim().min(1).max(500),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        slug: z.string().trim().min(1).max(60),
        qty: z.number().int().min(1).max(20),
        withSupport: z.boolean().default(false),
        supportQty: z.number().int().min(0).max(20).optional(),
      }),
    )
    .min(1)
    .max(20),
  promoCode: z.string().trim().max(40).optional().or(z.literal("")),
  metaMarketingConsent: z.boolean().optional(),
});

export const placeOrder = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => orderSchema.parse(input))
  .handler(async ({ data }) => {
    if (!(await enforcePublicSubmissionRateLimit("order"))) {
      return { ok: false as const, error: "Too many order attempts. Please try again later." };
    }

    // Recompute items + total server-side from the canonical catalog + settings.
    // Anything from the client (price, total, delivery fee, status) is discarded.
    const validatedItems: Array<{
      slug: string;
      qty: number;
      unit_price_tnd: number;
      with_support: boolean;
      support_qty: number;
      without_support_qty: number;
      support_name: string | null;
      support_unit_price_tnd: number;
      line_total_tnd: number;
      is_pre_order: boolean;
    }> = [];
    let subtotal = 0;

    for (const item of data.items) {
      const pricing = await getCanonicalProductPricing(item.slug);
      if (pricing == null) {
        return { ok: false as const, error: "Unknown product in cart." };
      }

      if (pricing.quantity > 0 && pricing.quantity < item.qty) {
        return {
          ok: false as const,
          error: `Not enough stock for ${item.slug}. Only ${pricing.quantity} left.`,
        };
      }

      const supportQty = item.supportQty ?? (item.withSupport ? item.qty : 0);
      if (supportQty < 0 || supportQty > item.qty) {
        return { ok: false as const, error: "Support quantity must be between 0 and total quantity." };
      }
      if (supportQty > 0 && !pricing.supportEnabled) {
        return { ok: false as const, error: "Support is not available for one of the products." };
      }

      const withSupport = supportQty > 0 && pricing.supportEnabled;
      const supportUnit = withSupport ? pricing.supportPrice : 0;
      const lineTotal = pricing.unitPrice * item.qty + supportUnit * supportQty;
      subtotal += lineTotal;

      validatedItems.push({
        slug: item.slug,
        qty: item.qty,
        unit_price_tnd: pricing.unitPrice,
        with_support: withSupport,
        support_qty: supportQty,
        without_support_qty: item.qty - supportQty,
        support_name: withSupport ? pricing.supportName : null,
        support_unit_price_tnd: supportUnit,
        line_total_tnd: lineTotal,
        is_pre_order: pricing.quantity === 0,
      });
    }

    const hasPreOrderItems = validatedItems.some((item) => item.is_pre_order);
    const deliveryFee = await fetchDeliveryFeeTND();

    let promoCode: string | null = null;
    let discountPercent: number | null = null;
    let discountAmount = 0;
    let appliedDiscountId: string | null = null;

    if (data.promoCode?.trim()) {
        const discount = await findActiveDiscountByCode(
          data.promoCode,
          data.items.map((item) => item.slug),
        );
        if (!discount) {
          return {
            ok: false as const,
            error: "This promo code is invalid, unavailable, or does not apply to your cart.",
          };
        }

        promoCode = normalizePromoCode(discount.code);
        discountPercent = discount.discountPercent;
        const eligibleProductSlugs = discount.eligibleProductSlugs;
        const eligibleSubtotal = eligibleProductSlugs
          ? validatedItems
              .filter((item) => eligibleProductSlugs.includes(item.slug))
              .reduce((sum, item) => sum + item.line_total_tnd, 0)
          : subtotal;
        discountAmount = calculateDiscountAmount(
          eligibleSubtotal,
          discount.discountType,
          discount.discountValue,
        );
        appliedDiscountId = discount.id;
      }
    else {
      const publicDiscount = await findActivePublicDiscount();
      if (publicDiscount) {
        promoCode = normalizePromoCode(publicDiscount.code);
        discountPercent = publicDiscount.discountValue;
        discountAmount = calculateDiscountAmount(
          subtotal,
          "percentage",
          publicDiscount.discountValue,
        );
        appliedDiscountId = publicDiscount.id;
      }
    }

      let total = subtotal - discountAmount + deliveryFee;

    const emailDeduplicationKey = getOrderEmailDeduplicationKey(
      {
        email: data.email,
        phone: data.phone,
        items: data.items.map((i) => ({
          slug: i.slug,
          qty: i.qty,
          supportQty: i.supportQty,
        })),
      },
      total,
    );
    const now = Date.now();
    const existingOrderRequest = recentOrderEmailRequests.get(emailDeduplicationKey);

    if (
      existingOrderRequest &&
      now - existingOrderRequest.createdAt < orderEmailDeduplicationWindowMs
    ) {
      if (data.metaMarketingConsent) {
        await sendMetaPurchaseEvent(
          existingOrderRequest.purchaseEventId,
          existingOrderRequest.total,
          validatedItems,
        ).catch((error) => {
          console.error(
            "Meta CAPI Purchase event failed:",
            error instanceof Error ? error.name : "Unknown error",
          );
        });
      }

      return {
        ok: true as const,
        orderRef: existingOrderRequest.orderRef,
        purchaseEventId: existingOrderRequest.purchaseEventId,
        total: existingOrderRequest.total,
        hasPreOrderItems: existingOrderRequest.hasPreOrderItems,
      };
    }

    const orderRef = generateOrderRef();
    const purchaseEventId = globalThis.crypto.randomUUID();

    let insertErrorMessage: string | null = null;
    let tableMissing = false;

    try {
      const orderPayload = {
        order_ref: orderRef,
        customer_name: data.name,
        email: data.email,
        phone: data.phone,
        city: data.city,
        address: data.address,
        notes: data.notes || null,
        items: validatedItems,
        currency: "TND",
        status: "pending",
      };

      if (appliedDiscountId) {
        const { data: applied, error } = await getExternalSupabaseAdmin().rpc(
          "create_order_with_discount",
          {
            p_order: orderPayload,
            p_discount_id: appliedDiscountId,
            p_subtotal: subtotal,
            p_delivery_fee: deliveryFee,
          },
        );
        if (error) {
          insertErrorMessage = error.message;
        } else if (
          applied &&
          typeof applied === "object" &&
          !Array.isArray(applied) &&
          typeof applied.total === "number" &&
          typeof applied.discount_amount === "number" &&
          (typeof applied.discount_percent === "number" || applied.discount_percent === null) &&
          typeof applied.promo_code === "string"
        ) {
          total = applied.total;
          discountAmount = applied.discount_amount;
          discountPercent = applied.discount_percent;
          promoCode = applied.promo_code;
        } else {
          insertErrorMessage = "The discounted order could not be confirmed.";
        }
      } else {
        const { error } = await getExternalSupabaseAdmin().from("orders").insert({
          ...orderPayload,
          total,
          delivery_fee: deliveryFee,
          promo_code: null,
          discount_percent: null,
          discount_amount: 0,
        });
        if (error) insertErrorMessage = error.message;
      }
    } catch (err) {
      insertErrorMessage = err instanceof Error ? err.message : "Unknown error";
    }

    if (insertErrorMessage) {
      tableMissing =
        insertErrorMessage.includes("Could not find the table") ||
        insertErrorMessage.includes("schema cache") ||
        insertErrorMessage.includes('relation "public.orders"') ||
        insertErrorMessage.includes("does not exist");

      if (!tableMissing) {
        console.error("placeOrder insert failed:", insertErrorMessage);
        if (
          insertErrorMessage.includes("promo code") ||
          insertErrorMessage.includes("products in your cart") ||
          insertErrorMessage.includes("decrease_product_stock")
        ) {
          return {
            ok: false as const,
            error: insertErrorMessage,
          };
        }
        const misconfigured =
          insertErrorMessage.includes("not configured") ||
          insertErrorMessage.includes("Missing Supabase");
        return {
          ok: false as const,
          error: misconfigured
            ? "Checkout is temporarily unavailable. Try again later."
            : "Could not save order.",
        };
      }

      console.error("orders table is unavailable.");
      return {
        ok: false as const,
        error: "Could not save order.",
      };
    }

    recentOrderEmailRequests.set(emailDeduplicationKey, {
      orderRef,
      purchaseEventId,
      total,
      hasPreOrderItems,
      createdAt: now,
    });
    setTimeout(() => {
      recentOrderEmailRequests.delete(emailDeduplicationKey);
    }, orderEmailDeduplicationWindowMs);

    if (data.metaMarketingConsent) {
      await sendMetaPurchaseEvent(purchaseEventId, total, validatedItems).catch((error) => {
        console.error(
          "Meta CAPI Purchase event failed:",
          error instanceof Error ? error.name : "Unknown error",
        );
      });
    }

    try {
      await sendAdminOrderPush({ order_ref: orderRef, total, currency: "TND" });
    } catch (pushError) {
      console.error("sendAdminOrderPush failed:", pushError);
    }

    // Resend order emails disabled for now.
    // try {
    //   await sendOrderEmails({
    //     orderRef,
    //     customerName: data.name,
    //     email: data.email,
    //     phone: data.phone,
    //     city: data.city,
    //     address: data.address,
    //     notes: data.notes ? data.notes : null,
    //     items: validatedItems,
    //     total,
    //   });
    // } catch (mailErr) {
    //   console.error("sendOrderEmails threw unexpectedly:", mailErr);
    // }

    try {
      await sendCheckoutSuccessEmail({
        email: data.email,
        customerName: data.name,
        discountActivated: Boolean(promoCode),
        promoCode,
        hasPreOrderItems,
      });
    } catch (mailErr) {
      console.error("sendCheckoutSuccessEmail failed:", mailErr);
    }

    return {
      ok: true as const,
      orderRef,
      purchaseEventId,
      total,
      deliveryFee,
      subtotal,
      promoCode,
      discountPercent,
      discountAmount,
      hasPreOrderItems,
    };
  });
