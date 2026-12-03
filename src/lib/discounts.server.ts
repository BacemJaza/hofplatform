import { getExternalSupabaseAdmin } from "@/integrations/supabase/external-admin.server";
import { normalizePromoCode } from "@/lib/discounts";

export type DiscountRow = {
  id: string;
  code: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  discount_percent: number;
  usage_count: number;
  usage_limit: number | null;
  max_uses_per_customer: number | null;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
  is_public: boolean;
};

export type AppliedDiscount = {
  id: string;
  code: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  discountPercent: number | null;
  eligibleProductSlugs: string[] | null;
};

export type PublicDiscount = {
  id: string;
  code: string;
  discountType: "percentage";
  discountValue: number;
  expiresAt: string | null;
};

export async function findActivePublicDiscount(): Promise<PublicDiscount | null> {
  const { data, error } = await getExternalSupabaseAdmin()
    .from("discounts")
    .select("id, code, discount_type, discount_value, usage_count, usage_limit, starts_at, expires_at, is_active, is_public")
    .eq("is_public", true)
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw new Error(`Public discount lookup failed: ${error.message}`);
  if (
    !data ||
    data.discount_type !== "percentage" ||
    (data.starts_at && new Date(data.starts_at).getTime() > Date.now()) ||
    (data.expires_at && new Date(data.expires_at).getTime() <= Date.now()) ||
    (data.usage_limit != null && data.usage_count >= data.usage_limit)
  ) {
    return null;
  }

  const { data: linkedProducts, error: linksError } = await getExternalSupabaseAdmin()
    .from("discount_products")
    .select("product_id")
    .eq("discount_id", data.id);
  if (linksError) throw new Error(`Public discount eligibility lookup failed: ${linksError.message}`);
  if ((linkedProducts?.length ?? 0) > 0) return null;

  return {
    id: data.id,
    code: data.code,
    discountType: "percentage",
    discountValue: Number(data.discount_value),
    expiresAt: data.expires_at,
  };
}

export async function findActiveDiscountByCode(
  code: string,
  productSlugs: string[] = [],
): Promise<AppliedDiscount | null> {
  const normalized = normalizePromoCode(code);
  if (!normalized) return null;

  const { data, error } = await getExternalSupabaseAdmin()
    .from("discounts")
    .select(
      "id, code, discount_type, discount_value, discount_percent, usage_count, usage_limit, starts_at, expires_at, max_uses_per_customer, is_active",
    )
    .eq("code", normalized)
    .maybeSingle();

  if (error) throw new Error(`Promo code lookup failed: ${error.message}`);
  if (
    !data ||
    !data.is_active ||
    (data.starts_at && new Date(data.starts_at).getTime() > Date.now()) ||
    (data.expires_at && new Date(data.expires_at).getTime() <= Date.now()) ||
    (data.usage_limit != null && data.usage_count >= data.usage_limit)
  ) {
    return null;
  }

  const { data: linkedProducts, error: linksError } = await getExternalSupabaseAdmin()
    .from("discount_products")
    .select("product_id, product:products(slug)")
    .eq("discount_id", data.id);
  if (linksError) throw new Error(`Promo eligibility lookup failed: ${linksError.message}`);

  const eligibleProductSlugs = (linkedProducts ?? [])
    .map((link) => {
      const product = Array.isArray(link.product) ? link.product[0] : link.product;
      return product?.slug ?? null;
    })
    .filter((slug): slug is string => Boolean(slug));
  const hasProductRestriction = (linkedProducts?.length ?? 0) > 0;

  if (
    hasProductRestriction &&
    productSlugs.length > 0 &&
    !productSlugs.some((slug) => eligibleProductSlugs.includes(slug))
  ) {
    return null;
  }

  return {
    id: data.id,
    code: data.code,
    discountType: data.discount_type,
    discountValue: Number(data.discount_value),
    discountPercent: data.discount_type === "percentage" ? Number(data.discount_value) : null,
    eligibleProductSlugs: hasProductRestriction ? eligibleProductSlugs : null,
  };
}

export async function incrementDiscountUsage(discountId: string): Promise<void> {
  const { error } = await getExternalSupabaseAdmin().rpc("increment_discount_usage", {
    discount_id: discountId,
  });

  if (error) {
    console.error("incrementDiscountUsage failed:", error.message);
  }
}
