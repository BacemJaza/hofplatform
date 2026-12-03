import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth";
import { supabase, type DiscountRow } from "../supabase";

export const discountsRouter = Router();
discountsRouter.use(requireAuth);

const promoCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9-]+$/, "Code must contain only letters, numbers, and hyphens.")
  .transform((value) => value.toUpperCase());

const discountSchema = z.object({
  code: promoCodeSchema,
  discount_type: z.enum(["percentage", "fixed"]).default("percentage"),
  discount_value: z.coerce.number().positive(),
  starts_at: z.string().datetime({ offset: true }).nullable().optional(),
  expires_at: z.string().datetime({ offset: true }).nullable().optional(),
  usage_limit: z.coerce.number().int().positive().nullable().optional(),
  max_uses_per_customer: z.coerce.number().int().positive().nullable().optional(),
  collaborator_id: z.string().uuid().nullable().optional(),
  product_ids: z.array(z.string().uuid()).max(100).default([]),
  is_public: z.boolean().default(false),
  is_active: z.boolean().default(true),
}).superRefine((value, ctx) => {
  if (value.is_public && value.discount_type !== "percentage") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["discount_type"], message: "Public campaigns must use percentage discounts." });
  }
  if (value.is_public && value.product_ids.length > 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["product_ids"], message: "Public campaigns must apply to all products." });
  }
  if (value.discount_type === "percentage" && value.discount_value > 100) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["discount_value"],
      message: "Percentage discounts cannot exceed 100.",
    });
  }
  if (value.starts_at && value.expires_at && value.expires_at <= value.starts_at) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["expires_at"],
      message: "Expiration must be later than the start date.",
    });
  }
});

const discountUpdateSchema = z
  .object({
    code: promoCodeSchema.optional(),
    discount_type: z.enum(["percentage", "fixed"]).optional(),
    discount_value: z.coerce.number().positive().optional(),
    starts_at: z.string().datetime({ offset: true }).nullable().optional(),
    expires_at: z.string().datetime({ offset: true }).nullable().optional(),
    usage_limit: z.coerce.number().int().positive().nullable().optional(),
    max_uses_per_customer: z.coerce.number().int().positive().nullable().optional(),
    collaborator_id: z.string().uuid().nullable().optional(),
    product_ids: z.array(z.string().uuid()).max(100).optional(),
    is_public: z.boolean().optional(),
    is_active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field is required.");

function formatDiscountInput(data: z.infer<typeof discountSchema>) {
  return {
    code: data.code,
    discount_type: data.discount_type,
    discount_value: data.discount_value,
    discount_percent: data.discount_type === "percentage" ? data.discount_value : 0,
    starts_at: data.starts_at ?? null,
    expires_at: data.expires_at ?? null,
    usage_limit: data.usage_limit ?? null,
    max_uses_per_customer: data.max_uses_per_customer ?? null,
    collaborator_id: data.collaborator_id ?? null,
    is_public: data.is_public,
    is_active: data.is_active,
  };
}

async function syncDiscountProducts(discountId: string, productIds: string[]) {
  return supabase.rpc("set_discount_products", {
    p_discount_id: discountId,
    p_product_ids: productIds,
  });
}

async function recordCollaboratorPromoActivity(
  collaboratorId: string | null,
  title: string,
  description: string,
) {
  if (!collaboratorId) return null;
  const { error } = await supabase.from("collaborator_activities").insert({
    collaborator_id: collaboratorId,
    activity_type: "promo_code",
    title,
    description,
  });
  return error;
}

discountsRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase
    .from("discounts")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ discounts: data as DiscountRow[] });
});

discountsRouter.get("/:id", async (req, res) => {
  const { data, error } = await supabase
    .from("discounts")
    .select("*")
    .eq("id", req.params.id)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }
  const { data: links, error: linksError } = await supabase
    .from("discount_products")
    .select("product_id")
    .eq("discount_id", req.params.id);
  if (linksError) {
    res.status(500).json({ error: linksError.message });
    return;
  }
  res.json({
    discount: {
      ...(data as DiscountRow),
      product_ids: (links ?? []).map((link) => link.product_id),
    },
  });
});

discountsRouter.post("/", async (req, res) => {
  const parsed = discountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }

  const { product_ids } = parsed.data;
  const { data, error } = await supabase
    .from("discounts")
    .insert(formatDiscountInput(parsed.data))
    .select("*")
    .single();

  if (error) {
    const message =
      error.code === "23505" ? "A discount with this code already exists." : error.message;
    res.status(error.code === "23505" ? 409 : 500).json({ error: message });
    return;
  }

  const { error: productsError } = await syncDiscountProducts(data.id, product_ids);
  if (productsError) {
    const { error: cleanupError } = await supabase.from("discounts").delete().eq("id", data.id);
    res.status(cleanupError ? 500 : 400).json({
      error: cleanupError
        ? `${productsError.message} Cleanup also failed: ${cleanupError.message}`
        : productsError.message,
    });
    return;
  }
  const activityError = await recordCollaboratorPromoActivity(
    data.collaborator_id,
    "Promo code created",
    `Created promo code ${data.code}${product_ids.length ? ` for ${product_ids.length} selected product${product_ids.length === 1 ? "" : "s"}` : " for all products"}.`,
  );
  if (activityError) {
    const { error: cleanupError } = await supabase.from("discounts").delete().eq("id", data.id);
    res.status(500).json({
      error: cleanupError
        ? `${activityError.message} Cleanup also failed: ${cleanupError.message}`
        : activityError.message,
    });
    return;
  }
  res.status(201).json({ discount: data as DiscountRow });
});

discountsRouter.put("/:id", async (req, res) => {
  const parsed = discountUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }

  const { data: current, error: currentError } = await supabase
    .from("discounts")
    .select("*")
    .eq("id", req.params.id)
    .maybeSingle();
  if (currentError) {
    res.status(500).json({ error: currentError.message });
    return;
  }
  if (!current) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }

  const { product_ids, ...changes } = parsed.data;
  const mergedType = changes.discount_type ?? current.discount_type;
  const mergedValue =
    changes.discount_value ??
    (changes.discount_type === undefined ? current.discount_value : undefined);
  if (mergedValue === undefined) {
    res.status(400).json({
      error: { discount_value: ["A value is required when changing discount type."] },
    });
    return;
  }
  if (mergedType === "percentage" && mergedValue > 100) {
    res.status(400).json({
      error: { discount_value: ["Percentage discounts cannot exceed 100."] },
    });
    return;
  }
  if (changes.is_public && mergedType !== "percentage") {
    res.status(400).json({
      error: { discount_type: ["Public campaigns must use percentage discounts."] },
    });
    return;
  }
  if ((changes.is_public ?? current.is_public) && product_ids && product_ids.length > 0) {
    res.status(400).json({
      error: { product_ids: ["Public campaigns must apply to all products."] },
    });
    return;
  }

  const merged = {
    ...current,
    ...changes,
    discount_type: mergedType,
    discount_value: mergedValue,
    discount_percent: mergedType === "percentage" ? mergedValue : 0,
  };
  if (merged.starts_at && merged.expires_at && merged.expires_at <= merged.starts_at) {
    res.status(400).json({
      error: { expires_at: ["Expiration must be later than the start date."] },
    });
    return;
  }

  const { data, error } = await supabase
    .from("discounts")
    .update({
      code: merged.code,
      discount_type: merged.discount_type,
      discount_value: merged.discount_value,
      discount_percent: merged.discount_percent,
      starts_at: merged.starts_at,
      expires_at: merged.expires_at,
      usage_limit: merged.usage_limit,
      max_uses_per_customer: merged.max_uses_per_customer,
      collaborator_id: merged.collaborator_id,
      is_public: merged.is_public,
      is_active: merged.is_active,
    })
    .eq("id", req.params.id)
    .select("*")
    .maybeSingle();

  if (error) {
    const message =
      error.code === "23505" ? "A discount with this code already exists." : error.message;
    res.status(error.code === "23505" ? 409 : 500).json({ error: message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }
  if (data.is_public) {
    const { error: productsError } = await syncDiscountProducts(data.id, []);
    if (productsError) {
      res.status(400).json({ error: productsError.message });
      return;
    }
  } else if (product_ids) {
    const { error: productsError } = await syncDiscountProducts(data.id, product_ids);
    if (productsError) {
      res.status(400).json({ error: productsError.message });
      return;
    }
  }
  if (data.collaborator_id !== current.collaborator_id) {
    const oldActivityError = await recordCollaboratorPromoActivity(
      current.collaborator_id,
      "Promo code unassigned",
      `Promo code ${data.code} was unassigned.`,
    );
    const activityError = await recordCollaboratorPromoActivity(
      data.collaborator_id,
      "Promo code assigned",
      `Promo code ${data.code} was assigned.`,
    );
    if (oldActivityError || activityError) {
      res.status(500).json({ error: oldActivityError?.message ?? activityError?.message });
      return;
    }
  } else if (
    data.collaborator_id &&
    (Object.keys(changes).length > 0 || product_ids !== undefined)
  ) {
    const activityError = await recordCollaboratorPromoActivity(
      data.collaborator_id,
      "Promo code updated",
      `Promo code ${data.code} was updated.`,
    );
    if (activityError) {
      res.status(500).json({ error: activityError.message });
      return;
    }
  }
  res.json({ discount: data as DiscountRow });
});

discountsRouter.patch("/:id/status", async (req, res) => {
  const parsed = z.object({ is_active: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }

  const { data, error } = await supabase
    .from("discounts")
    .select("collaborator_id,code,is_active")
    .eq("id", req.params.id)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }

  const { data: updated, error: updateError } = await supabase
    .from("discounts")
    .update({ is_active: parsed.data.is_active })
    .eq("id", req.params.id)
    .select("*")
    .maybeSingle();

  if (updateError) {
    res.status(500).json({ error: updateError.message });
    return;
  }
  if (!updated) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }

  const activityError = data.is_active === parsed.data.is_active
    ? null
    : await recordCollaboratorPromoActivity(
        data.collaborator_id,
        `Promo code ${parsed.data.is_active ? "activated" : "deactivated"}`,
        `Promo code ${data.code} was ${parsed.data.is_active ? "activated" : "deactivated"}.`,
      );
  if (activityError) {
    res.status(500).json({ error: activityError.message });
    return;
  }
  res.json({ discount: updated as DiscountRow });
});

discountsRouter.delete("/:id", async (req, res) => {
  const { data: current, error: currentError } = await supabase
    .from("discounts")
    .select("code,collaborator_id")
    .eq("id", req.params.id)
    .maybeSingle();
  if (currentError) {
    res.status(500).json({ error: currentError.message });
    return;
  }
  if (!current) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }

  const { error, count } = await supabase
    .from("discounts")
    .delete({ count: "exact" })
    .eq("id", req.params.id);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!count) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }
  const activityError = await recordCollaboratorPromoActivity(
    current.collaborator_id,
    "Promo code deleted",
    `Promo code ${current.code} was deleted.`,
  );
  if (activityError) {
    res.status(500).json({ error: activityError.message });
    return;
  }
  res.json({ ok: true });
});
