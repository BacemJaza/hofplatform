import { Router } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireAuth } from "../auth";
import { supabase, type ProductRow } from "../supabase";

export const productsRouter = Router();
productsRouter.use(requireAuth);

const PRODUCT_IMAGE_BUCKET = "product-images";
const productImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});
const productImageTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);

productsRouter.post("/image-upload", productImageUpload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: "Choose an image file to upload." });
    return;
  }

  const extension = productImageTypes.get(file.mimetype);
  if (!extension) {
    res.status(400).json({ error: "Use a JPEG, PNG, WebP, or AVIF image." });
    return;
  }

  const path = `${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).upload(path, file.buffer, {
    contentType: file.mimetype,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    res.status(500).json({ error: `Image upload failed: ${error.message}` });
    return;
  }

  const { data } = supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path);
  res.status(201).json({ url: data.publicUrl });
});

const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case.");

const imageUrlSchema = z.string().trim().min(1).max(500);
const productStatusSchema = z.enum(["active", "inactive", "coming_soon"]);

const productIdsSchema = z.array(z.string().uuid()).min(1).max(500);
const bulkProductUpdateSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("price"),
    ids: productIdsSchema,
    price_eur: z.coerce.number().positive().max(99999),
  }),
  z.object({
    action: z.literal("schedule"),
    ids: productIdsSchema,
    scheduled_activation_at: z.string().datetime({ offset: true }).refine(
      (value) => new Date(value).getTime() > Date.now(),
      "Choose a future date and time.",
    ),
  }),
  z.object({
    action: z.literal("story"),
    ids: productIdsSchema,
    story: z.string().trim().min(1).max(5000),
  }),
]);

const productSchema = z
  .object({
    slug: slugSchema,
    name: z.string().trim().min(1).max(120),
    label: z.string().trim().min(1).max(200),
    width_cm: z.coerce.number().positive().max(999).default(90),
    height_cm: z.coerce.number().positive().max(999).default(140),
    price_eur: z.coerce.number().positive().max(99999),
    discount_percent: z.coerce.number().min(0).max(100).default(0),
    quantity: z.coerce.number().nonnegative().max(999999).default(0),
    image_urls: z.array(imageUrlSchema).min(1).max(20),
    story: z.string().trim().min(1).max(5000),
    tags: z.array(z.string().trim().min(1).max(60)).default([]),
    is_active: z.boolean().default(false),
    status: productStatusSchema.optional(),
    scheduled_activation_at: z.string().datetime({ offset: true }).nullable().optional(),
    support_enabled: z.boolean().default(false),
    support_name: z.string().trim().max(120).nullable().optional(),
    support_price_eur: z.coerce.number().min(0).max(99999).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.support_enabled) {
      if (!data.support_name || data.support_name.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["support_name"],
          message: "Support name is required when support is enabled.",
        });
      }
      if (data.support_price_eur == null || Number.isNaN(data.support_price_eur)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["support_price_eur"],
          message: "Support price is required when support is enabled.",
        });
      }
    }
  })
  .transform((data) => {
    const image_urls = data.image_urls.map((u) => u.trim()).filter(Boolean);
    const support_enabled = data.support_enabled;
    return {
      slug: data.slug,
      name: data.name,
      label: data.label,
      width_cm: data.width_cm,
      height_cm: data.height_cm,
      price_eur: data.price_eur,
      discount_percent: data.discount_percent,
      quantity: data.quantity,
      image_urls,
      image_url: image_urls[0],
      story: data.story,
      tags: data.tags,
      is_active: data.status ? data.status !== "inactive" : data.is_active,
      status: data.status ?? (data.is_active ? "active" : "inactive"),
      scheduled_activation_at:
        data.status === "coming_soon" ? (data.scheduled_activation_at ?? null) : null,
      support_enabled,
      support_name: support_enabled ? data.support_name!.trim() : null,
      support_price_eur: support_enabled ? Number(data.support_price_eur) : null,
    };
  });

const productUpdateSchema = z
  .object({
    slug: slugSchema.optional(),
    name: z.string().trim().min(1).max(120).optional(),
    label: z.string().trim().min(1).max(200).optional(),
    width_cm: z.coerce.number().positive().max(999).optional(),
    height_cm: z.coerce.number().positive().max(999).optional(),
    price_eur: z.coerce.number().positive().max(99999).optional(),
    discount_percent: z.coerce.number().min(0).max(100).optional(),
    quantity: z.coerce.number().nonnegative().max(999999).optional(),
    image_urls: z.array(imageUrlSchema).min(1).max(20).optional(),
    story: z.string().trim().min(1).max(5000).optional(),
    tags: z.array(z.string().trim().min(1).max(60)).optional(),
    is_active: z.boolean().optional(),
    status: productStatusSchema.optional(),
    scheduled_activation_at: z.string().datetime({ offset: true }).nullable().optional(),
    support_enabled: z.boolean().optional(),
    support_name: z.string().trim().max(120).nullable().optional(),
    support_price_eur: z.coerce.number().min(0).max(99999).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field is required.")
  .superRefine((data, ctx) => {
    if (data.support_enabled === true) {
      if (data.support_name != null && data.support_name.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["support_name"],
          message: "Support name is required when support is enabled.",
        });
      }
    }
  })
  .transform((data) => {
    const next: Record<string, unknown> = { ...data };
    if (data.image_urls) {
      const image_urls = data.image_urls.map((u) => u.trim()).filter(Boolean);
      next.image_urls = image_urls;
      next.image_url = image_urls[0];
    }
    if (data.support_enabled === false) {
      next.support_name = null;
      next.support_price_eur = null;
    }
    if (data.status) {
      next.is_active = data.status !== "inactive";
      if (data.status !== "coming_soon") next.scheduled_activation_at = null;
    } else if (data.is_active !== undefined) {
      next.status = data.is_active ? "active" : "inactive";
      next.scheduled_activation_at = null;
    }
    return next;
  });

productsRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ products: data as ProductRow[] });
});

productsRouter.post("/bulk", async (req, res) => {
  const parsed = bulkProductUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }

  const update =
    parsed.data.action === "price"
      ? { price_eur: parsed.data.price_eur }
      : parsed.data.action === "schedule"
        ? {
            status: "coming_soon" as const,
            is_active: true,
            scheduled_activation_at: parsed.data.scheduled_activation_at,
          }
        : { story: parsed.data.story };

  const { data, error } = await supabase
    .from("products")
    .update(update)
    .in("id", parsed.data.ids)
    .select("*");

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data?.length) {
    res.status(404).json({ error: "No selected products were found." });
    return;
  }

  res.json({ products: data as ProductRow[] });
});

productsRouter.get("/:id", async (req, res) => {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("id", req.params.id)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ product: data as ProductRow });
});

productsRouter.post("/", async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }

  const { data, error } = await supabase
    .from("products")
    .insert(parsed.data)
    .select("*")
    .single();

  if (error) {
    const message =
      error.code === "23505" ? "A product with this slug already exists." : error.message;
    res.status(error.code === "23505" ? 409 : 500).json({ error: message });
    return;
  }
  res.status(201).json({ product: data as ProductRow });
});

productsRouter.put("/:id", async (req, res) => {
  const parsed = productUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }

  const { data, error } = await supabase
    .from("products")
    .update(parsed.data)
    .eq("id", req.params.id)
    .select("*")
    .maybeSingle();

  if (error) {
    const message =
      error.code === "23505" ? "A product with this slug already exists." : error.message;
    res.status(error.code === "23505" ? 409 : 500).json({ error: message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ product: data as ProductRow });
});

productsRouter.patch("/:id/active", async (req, res) => {
  const parsed = z.object({ is_active: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "is_active must be a boolean." });
    return;
  }

  const { data, error } = await supabase
    .from("products")
    .update({
      is_active: parsed.data.is_active,
      status: parsed.data.is_active ? "active" : "inactive",
      scheduled_activation_at: null,
    })
    .eq("id", req.params.id)
    .select("*")
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ product: data as ProductRow });
});

productsRouter.patch("/:id/status", async (req, res) => {
  const parsed = z.object({ status: productStatusSchema }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "status must be active, inactive, or coming_soon." });
    return;
  }

  const { data, error } = await supabase
    .from("products")
    .update({
      status: parsed.data.status,
      is_active: parsed.data.status !== "inactive",
      ...(parsed.data.status === "coming_soon" ? {} : { scheduled_activation_at: null }),
    })
    .eq("id", req.params.id)
    .select("*")
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ product: data as ProductRow });
});

productsRouter.delete("/:id", async (req, res) => {
  const { error, count } = await supabase
    .from("products")
    .delete({ count: "exact" })
    .eq("id", req.params.id);

  if (error) {
    const linkedToPromoEligibility =
      error.code === "23503" && error.message.includes("discount_products");
    res.status(linkedToPromoEligibility ? 409 : 500).json({
      error: linkedToPromoEligibility
        ? "This product is used by a promo code's product eligibility. Remove it from that promo code before deleting the product."
        : error.message,
    });
    return;
  }
  if (!count) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ ok: true });
});
