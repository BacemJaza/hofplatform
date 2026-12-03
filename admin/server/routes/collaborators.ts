import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth";
import { supabase } from "../supabase";

export const collaboratorsRouter = Router();
collaboratorsRouter.use(requireAuth);

const platforms = ["instagram", "tiktok", "youtube", "facebook", "other"] as const;
const categories = [
  "influencer",
  "content_creator",
  "brand_ambassador",
  "photographer",
  "brand",
  "other",
] as const;
const statuses = ["to_contact", "contacted", "interested", "not_interested"] as const;
const collaborationTypes = [
  "gifted_product",
  "paid_promotion",
  "product_exchange",
  "sponsorship",
  "other",
] as const;
const activityTypes = [
  "contact",
  "follow_up",
  "response",
  "status_change",
  "product",
  "promo_code",
  "agreement",
  "note",
  "other",
] as const;

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const dateOnly = z.string().date().nullable().optional();
const url = z
  .string()
  .trim()
  .url()
  .max(500)
  .refine((value) => /^https?:\/\//i.test(value), "Use an http or https URL.")
  .nullable()
  .optional();
const collaboratorFields = z.object({
  full_name: z.string().trim().min(1).max(160),
  username: optionalText(100),
  profile_image_url: url,
  email: z.string().trim().email().max(255).nullable().optional().or(z.literal("")),
  phone: optionalText(40),
  country: optionalText(100),
  platform: z.enum(platforms),
  profile_url: url,
  category: z.enum(categories),
  status: z.enum(statuses),
  first_contacted_at: dateOnly,
  last_contact_at: dateOnly,
  next_follow_up_at: dateOnly,
  collaboration_type: z.enum(collaborationTypes),
  description: optionalText(5000),
  internal_notes: optionalText(10000),
  deliverables: z.array(z.string().trim().min(1).max(200)).max(30),
  budget_tnd: z.coerce.number().min(0).max(10000000).nullable().optional(),
  start_date: dateOnly,
  end_date: dateOnly,
});

const collaboratorPayload = collaboratorFields.extend({
  product_ids: z.array(z.string().uuid()).max(100).default([]),
});

function validateDateRange(
  value: { start_date?: string | null; end_date?: string | null },
  ctx: z.RefinementCtx,
) {
  if (value.start_date && value.end_date && value.end_date < value.start_date) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["end_date"],
      message: "End date must be on or after the start date.",
    });
  }
}

const collaboratorSchema = collaboratorPayload.superRefine(validateDateRange);

const collaboratorUpdateSchema = collaboratorPayload
  .partial()
  .refine((value) => Object.keys(value).length > 0, "At least one field is required.")
  .superRefine(validateDateRange);

const activitySchema = z.object({
  activity_type: z.enum(activityTypes).default("note"),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(5000).nullable().optional(),
  occurred_at: z.string().datetime({ offset: true }).optional(),
});

const collaboratorEmailSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(1)
    .max(140)
    .refine((value) => !/[\r\n]/.test(value)),
  heading: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(10000),
  productIds: z
    .array(z.string().uuid())
    .max(12)
    .default([])
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Products cannot be selected more than once.",
    ),
  promoCodeIds: z
    .array(z.string().uuid())
    .max(12)
    .default([])
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Promo codes cannot be selected more than once.",
    ),
});

function validationError(error: z.ZodError) {
  return error.flatten().fieldErrors;
}

function statusTitle(status: string) {
  return status.replaceAll("_", " ");
}

collaboratorsRouter.get("/dashboard", async (_req, res) => {
  const [collaboratorsResult, activitiesResult] = await Promise.all([
    supabase
      .from("collaborators")
      .select("id,status,next_follow_up_at,created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("collaborator_activities")
      .select(
        "id,collaborator_id,collaborator_name,activity_type,title,description,occurred_at,created_at,collaborator:collaborators(id,full_name)",
      )
      .order("occurred_at", { ascending: false })
      .limit(12),
  ]);

  if (collaboratorsResult.error || activitiesResult.error) {
    res.status(500).json({
      error: collaboratorsResult.error?.message ?? activitiesResult.error?.message,
    });
    return;
  }

  const collaborators = collaboratorsResult.data ?? [];
  const count = (status: (typeof statuses)[number]) =>
    collaborators.filter((collaborator) => collaborator.status === status).length;

  res.json({
    stats: {
      total: collaborators.length,
      toContact: count("to_contact"),
      contacted: count("contacted"),
      interested: count("interested"),
      notInterested: count("not_interested"),
      overdueFollowUps: collaborators.filter(
        (collaborator) =>
          collaborator.next_follow_up_at != null &&
          collaborator.next_follow_up_at < new Date().toISOString().slice(0, 10) &&
          collaborator.status !== "not_interested",
      ).length,
    },
    recentActivities: activitiesResult.data ?? [],
  });
});

collaboratorsRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase
    .from("collaborators")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ collaborators: data });
});

collaboratorsRouter.post("/", async (req, res) => {
  const parsed = collaboratorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: validationError(parsed.error) });
    return;
  }

  const { product_ids, ...fields } = parsed.data;
  const { data, error } = await supabase.from("collaborators").insert(fields).select("*").single();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const { error: productsError } = await supabase.rpc("set_collaborator_products", {
    p_collaborator_id: data.id,
    p_product_ids: product_ids,
  });
  if (productsError) {
    const { error: cleanupError } = await supabase.from("collaborators").delete().eq("id", data.id);
    res.status(cleanupError ? 500 : 400).json({
      error: cleanupError
        ? `${productsError.message} Cleanup also failed: ${cleanupError.message}`
        : productsError.message,
    });
    return;
  }

  const productDescription = product_ids.length
    ? `${product_ids.length} catalog product${product_ids.length === 1 ? "" : "s"} assigned.`
    : undefined;
  const { error: activityError } = await supabase.from("collaborator_activities").insert({
    collaborator_id: data.id,
    activity_type: "note",
    title: "Collaborator added",
    description: productDescription,
  });
  if (activityError) {
    const { error: cleanupError } = await supabase.from("collaborators").delete().eq("id", data.id);
    res.status(500).json({
      error: cleanupError
        ? `${activityError.message} Cleanup also failed: ${cleanupError.message}`
        : activityError.message,
    });
    return;
  }

  res.status(201).json({ collaborator: data });
});

collaboratorsRouter.get("/:id", async (req, res) => {
  const idParsed = z.string().uuid().safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }

  const { data: collaborator, error } = await supabase
    .from("collaborators")
    .select("*")
    .eq("id", idParsed.data)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!collaborator) {
    res.status(404).json({ error: "Collaborator not found." });
    return;
  }

  const [productLinks, discounts, activities] = await Promise.all([
    supabase
      .from("collaborator_products")
      .select(
        "product_id,product:products(id,slug,name,label,price_eur,image_url,image_urls,status,is_active)",
      )
      .eq("collaborator_id", idParsed.data),
    supabase
      .from("discounts")
      .select("*")
      .eq("collaborator_id", idParsed.data)
      .order("created_at", { ascending: false }),
    supabase
      .from("collaborator_activities")
      .select("*")
      .eq("collaborator_id", idParsed.data)
      .order("occurred_at", { ascending: false }),
  ]);

  const relationError = productLinks.error ?? discounts.error ?? activities.error;
  if (relationError) {
    res.status(500).json({ error: relationError.message });
    return;
  }

  const discountIds = (discounts.data ?? []).map((discount) => discount.id);
  const discountProducts = discountIds.length
    ? await supabase
        .from("discount_products")
        .select("discount_id,product_id,product:products(id,slug,name,image_url,image_urls)")
        .in("discount_id", discountIds)
    : { data: [], error: null };
  if (discountProducts.error) {
    res.status(500).json({ error: discountProducts.error.message });
    return;
  }

  res.json({
    collaborator,
    products: productLinks.data ?? [],
    discounts: (discounts.data ?? []).map((discount) => ({
      ...discount,
      products: (discountProducts.data ?? [])
        .filter((link) => link.discount_id === discount.id)
        .map((link) => link.product),
    })),
    activities: activities.data ?? [],
  });
});

collaboratorsRouter.put("/:id", async (req, res) => {
  const parsedId = z.string().uuid().safeParse(req.params.id);
  const parsed = collaboratorUpdateSchema.safeParse(req.body);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: validationError(parsed.error) });
    return;
  }

  const { data: existing, error: existingError } = await supabase
    .from("collaborators")
    .select("status")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (existingError) {
    res.status(500).json({ error: existingError.message });
    return;
  }
  if (!existing) {
    res.status(404).json({ error: "Collaborator not found." });
    return;
  }

  const { product_ids, ...fields } = parsed.data;
  const { data: existingProductLinks, error: existingLinksError } = product_ids
    ? await supabase
        .from("collaborator_products")
        .select("product_id")
        .eq("collaborator_id", parsedId.data)
    : { data: null, error: null };
  if (existingLinksError) {
    res.status(500).json({ error: existingLinksError.message });
    return;
  }
  const productLinksChanged =
    product_ids !== undefined &&
    [...product_ids].sort().join(",") !==
      (existingProductLinks ?? [])
        .map((link) => link.product_id)
        .sort()
        .join(",");

  const { data, error } = await supabase
    .from("collaborators")
    .update(fields)
    .eq("id", parsedId.data)
    .select("*")
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Collaborator not found." });
    return;
  }

  if (product_ids) {
    const { error: productsError } = await supabase.rpc("set_collaborator_products", {
      p_collaborator_id: parsedId.data,
      p_product_ids: product_ids,
    });
    if (productsError) {
      res.status(400).json({ error: productsError.message });
      return;
    }
  }

  if (productLinksChanged) {
    const { error: productsActivityError } = await supabase.from("collaborator_activities").insert({
      collaborator_id: parsedId.data,
      activity_type: "product",
      title: "Product assignments updated",
      description: `${product_ids?.length ?? 0} catalog product${product_ids?.length === 1 ? "" : "s"} assigned.`,
    });
    if (productsActivityError) {
      res.status(500).json({ error: productsActivityError.message });
      return;
    }
  }

  if (parsed.data.status && parsed.data.status !== existing.status) {
    const { error: activityError } = await supabase.from("collaborator_activities").insert({
      collaborator_id: parsedId.data,
      activity_type: "status_change",
      title: `Status changed to ${statusTitle(parsed.data.status)}`,
      description: `Previous status: ${statusTitle(existing.status)}.`,
    });
    if (activityError) {
      res.status(500).json({ error: activityError.message });
      return;
    }
  }

  res.json({ collaborator: data });
});

collaboratorsRouter.post("/:id/email", async (req, res) => {
  const parsedId = z.string().uuid().safeParse(req.params.id);
  const parsed = collaboratorEmailSchema.safeParse(req.body);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: validationError(parsed.error) });
    return;
  }

  const { data: collaborator, error: collaboratorError } = await supabase
    .from("collaborators")
    .select("id, full_name, email")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (collaboratorError) {
    res.status(500).json({ error: collaboratorError.message });
    return;
  }
  if (!collaborator) {
    res.status(404).json({ error: "Collaborator not found." });
    return;
  }
  if (!collaborator.email) {
    res.status(400).json({ error: "Add an email address to this collaborator first." });
    return;
  }

  const productsResult = parsed.data.productIds.length
    ? await supabase
        .from("products")
        .select("id,name,image_url,image_urls")
        .in("id", parsed.data.productIds)
    : { data: [], error: null };
  if (productsResult.error) {
    res.status(500).json({ error: productsResult.error.message });
    return;
  }
  if ((productsResult.data ?? []).length !== parsed.data.productIds.length) {
    res.status(400).json({ error: "One or more selected products could not be found." });
    return;
  }

  const productsById = new Map((productsResult.data ?? []).map((product) => [product.id, product]));
  const emailProducts = parsed.data.productIds.map((productId) => {
    const product = productsById.get(productId)!;
    const imagePath = product.image_urls?.[0] || product.image_url;
    let imageUrl: string | null = null;
    if (imagePath) {
      try {
        const parsedImageUrl = new URL(imagePath, "https://www.houseofflags.tn");
        if (parsedImageUrl.protocol === "https:") imageUrl = parsedImageUrl.toString();
      } catch {
        imageUrl = null;
      }
    }

    return {
      name: product.name,
      imageUrl,
    };
  });

  const promoCodesResult = parsed.data.promoCodeIds.length
    ? await supabase
        .from("discounts")
        .select("id,code,discount_type,discount_value,is_active,expires_at")
        .eq("collaborator_id", collaborator.id)
        .in("id", parsed.data.promoCodeIds)
    : { data: [], error: null };
  if (promoCodesResult.error) {
    res.status(500).json({ error: promoCodesResult.error.message });
    return;
  }
  if ((promoCodesResult.data ?? []).length !== parsed.data.promoCodeIds.length) {
    res
      .status(400)
      .json({ error: "One or more selected promo codes are not assigned to this collaborator." });
    return;
  }

  const promoCodesById = new Map(
    (promoCodesResult.data ?? []).map((promoCode) => [promoCode.id, promoCode]),
  );
  const emailPromoCodes = parsed.data.promoCodeIds.map((promoCodeId) => {
    const promoCode = promoCodesById.get(promoCodeId)!;
    const value =
      promoCode.discount_type === "percentage"
        ? `${Number(promoCode.discount_value)}% off`
        : `${Math.round(Number(promoCode.discount_value))} TND off`;
    const status = promoCode.is_active ? "Active" : "Inactive";
    const expiration = promoCode.expires_at
      ? ` · Expires ${new Date(promoCode.expires_at).toLocaleDateString("en-GB")}`
      : "";
    return {
      code: promoCode.code,
      description: `${value} · ${status}${expiration}`,
    };
  });

  const { error: sendError } = await supabase.functions.invoke("send-collaborator-email", {
    body: {
      email: collaborator.email,
      customerName: collaborator.full_name,
      ...parsed.data,
      products: emailProducts,
      promoCodes: emailPromoCodes,
    },
  });
  if (sendError) {
    console.error("Collaborator email send failed:", sendError.message);
    res.status(502).json({ error: `Email could not be sent: ${sendError.message}` });
    return;
  }

  const occurredAt = new Date().toISOString();
  const { error: activityError } = await supabase.from("collaborator_activities").insert({
    collaborator_id: collaborator.id,
    activity_type: "contact",
    title: `Email sent: ${parsed.data.subject}`,
    description: `Sent to ${collaborator.email}.`,
    occurred_at: occurredAt,
  });
  if (activityError) {
    console.error("Collaborator email activity record failed:", activityError.message);
  }

  let activityRecorded = !activityError;
  if (!activityError) {
    const { error: contactError } = await supabase
      .from("collaborators")
      .update({ last_contact_at: occurredAt.slice(0, 10) })
      .eq("id", collaborator.id);
    if (contactError) {
      activityRecorded = false;
      console.error("Collaborator email last-contact update failed:", contactError.message);
    }
  }

  res.json({ ok: true, activityRecorded });
});

collaboratorsRouter.post("/:id/activities", async (req, res) => {
  const parsedId = z.string().uuid().safeParse(req.params.id);
  const parsed = activitySchema.safeParse(req.body);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: validationError(parsed.error) });
    return;
  }

  const { data, error } = await supabase
    .from("collaborator_activities")
    .insert({ collaborator_id: parsedId.data, ...parsed.data })
    .select("*")
    .single();
  if (error) {
    res.status(error.code === "23503" ? 404 : 500).json({ error: error.message });
    return;
  }

  if (["contact", "follow_up", "response"].includes(parsed.data.activity_type)) {
    const { error: contactError } = await supabase
      .from("collaborators")
      .update({ last_contact_at: data.occurred_at.slice(0, 10) })
      .eq("id", parsedId.data);
    if (contactError) {
      res.status(500).json({ error: contactError.message });
      return;
    }
  }
  res.status(201).json({ activity: data });
});

collaboratorsRouter.delete("/:id", async (req, res) => {
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }

  const { error, count } = await supabase
    .from("collaborators")
    .delete({ count: "exact" })
    .eq("id", parsedId.data);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!count) {
    res.status(404).json({ error: "Collaborator not found." });
    return;
  }
  res.json({ ok: true });
});
