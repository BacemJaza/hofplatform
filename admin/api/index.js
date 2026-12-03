// server/app.ts
import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";

// server/routes/auth.ts
import { createHmac } from "node:crypto";
import { Router } from "express";
import { z } from "zod";

// server/env.ts
import "dotenv/config";
function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
function assertServiceRoleKey(key) {
  if (key.startsWith("sb_publishable_")) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is a publishable key. Use the Supabase secret/service_role key so admin writes can bypass RLS."
    );
  }
  if (key.startsWith("eyJ")) {
    try {
      const payload = JSON.parse(
        Buffer.from(key.split(".")[1] ?? "", "base64url").toString("utf8")
      );
      if (payload.role === "anon") {
        throw new Error(
          "SUPABASE_SERVICE_ROLE_KEY is an anon JWT. Use the service_role secret from Supabase \u2192 Project Settings \u2192 API."
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("SUPABASE_SERVICE_ROLE_KEY")) {
        throw err;
      }
    }
  }
  return key;
}
var env = {
  port: Number(process.env.PORT ?? 3001),
  adminAccessCode: required("ADMIN_ACCESS_CODE"),
  sessionSecret: required("SESSION_SECRET"),
  supabaseUrl: required("SUPABASE_URL"),
  supabaseServiceRoleKey: assertServiceRoleKey(required("SUPABASE_SERVICE_ROLE_KEY")),
  /** Storefront origin for resolving relative product image paths (e.g. http://localhost:5173). */
  storefrontUrl: process.env.STOREFRONT_URL?.trim() || "http://localhost:5173",
  isProduction: process.env.NODE_ENV === "production"
};

// server/supabase.ts
import { createClient } from "@supabase/supabase-js";
var supabase = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

// server/auth.ts
import crypto from "node:crypto";
var COOKIE_NAME = "hof_admin_session";
var SESSION_TTL_MS = 12 * 60 * 60 * 1e3;
function sign(payload) {
  return crypto.createHmac("sha256", env.sessionSecret).update(payload).digest("hex");
}
function createSessionToken() {
  const expires = Date.now() + SESSION_TTL_MS;
  const payload = `admin:${expires}`;
  return `${payload}.${sign(payload)}`;
}
function verifySessionToken(token) {
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  if (sign(payload) !== signature) return false;
  const [, expiresRaw] = payload.split(":");
  const expires = Number(expiresRaw);
  return Number.isFinite(expires) && expires > Date.now();
}
function setSessionCookie(res) {
  const token = createSessionToken();
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    maxAge: SESSION_TTL_MS,
    path: "/"
  });
}
function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: "/" });
}
function requireAuth(req, res, next) {
  const token = req.cookies[COOKIE_NAME];
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}
function checkAccessCode(code) {
  const a = Buffer.from(code.trim());
  const b = Buffer.from(env.adminAccessCode);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// server/routes/auth.ts
var authRouter = Router();
function getClientHash(req) {
  const clientIp = req.ip || req.socket.remoteAddress || "unknown";
  return createHmac("sha256", env.sessionSecret).update(clientIp).digest("hex");
}
async function limitLoginAttempts(req, res, next) {
  const { data, error } = await supabase.rpc("consume_admin_login_attempt", {
    p_client_hash: getClientHash(req)
  });
  if (error) {
    console.error("Admin login rate-limit check failed:", error.message);
    res.status(503).json({ error: "Login is temporarily unavailable." });
    return;
  }
  const attempt = Array.isArray(data) ? data[0] : null;
  if (!attempt || typeof attempt.allowed !== "boolean" || typeof attempt.retry_after_seconds !== "number") {
    console.error("Admin login rate-limit check returned an invalid response.");
    res.status(503).json({ error: "Login is temporarily unavailable." });
    return;
  }
  if (!attempt.allowed) {
    res.setHeader("Retry-After", String(attempt.retry_after_seconds));
    res.status(429).json({ error: "Too many login attempts. Try again later." });
    return;
  }
  next();
}
authRouter.post("/login", limitLoginAttempts, async (req, res) => {
  const parsed = z.object({ code: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Access code is required." });
    return;
  }
  if (!checkAccessCode(parsed.data.code)) {
    res.status(401).json({ error: "Invalid access code." });
    return;
  }
  const { error } = await supabase.rpc("clear_admin_login_attempts", {
    p_client_hash: getClientHash(req)
  });
  if (error) {
    console.error("Admin login rate-limit reset failed:", error.message);
    res.status(503).json({ error: "Login is temporarily unavailable." });
    return;
  }
  setSessionCookie(res);
  res.json({ ok: true });
});
authRouter.post("/logout", requireAuth, (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});
authRouter.get("/me", (req, res) => {
  const token = req.cookies.hof_admin_session;
  res.json({ authenticated: verifySessionToken(token) });
});

// server/routes/products.ts
import { Router as Router2 } from "express";
import { z as z2 } from "zod";
var productsRouter = Router2();
productsRouter.use(requireAuth);
var slugSchema = z2.string().trim().min(1).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case.");
var imageUrlSchema = z2.string().trim().min(1).max(500);
var productStatusSchema = z2.enum(["active", "inactive", "coming_soon"]);
var productSchema = z2.object({
  slug: slugSchema,
  name: z2.string().trim().min(1).max(120),
  label: z2.string().trim().min(1).max(200),
  width_cm: z2.coerce.number().positive().max(999).default(90),
  height_cm: z2.coerce.number().positive().max(999).default(140),
  price_eur: z2.coerce.number().positive().max(99999),
  discount_percent: z2.coerce.number().min(0).max(100).default(0),
  quantity: z2.coerce.number().nonnegative().max(999999).default(0),
  image_urls: z2.array(imageUrlSchema).min(1).max(20),
  story: z2.string().trim().min(1).max(5e3),
  tags: z2.array(z2.string().trim().min(1).max(60)).default([]),
  is_active: z2.boolean().default(false),
  status: productStatusSchema.optional(),
  scheduled_activation_at: z2.string().datetime({ offset: true }).nullable().optional(),
  support_enabled: z2.boolean().default(false),
  support_name: z2.string().trim().max(120).nullable().optional(),
  support_price_eur: z2.coerce.number().min(0).max(99999).nullable().optional()
}).superRefine((data, ctx) => {
  if (data.support_enabled) {
    if (!data.support_name || data.support_name.trim().length === 0) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["support_name"],
        message: "Support name is required when support is enabled."
      });
    }
    if (data.support_price_eur == null || Number.isNaN(data.support_price_eur)) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["support_price_eur"],
        message: "Support price is required when support is enabled."
      });
    }
  }
}).transform((data) => {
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
    scheduled_activation_at: data.status === "coming_soon" ? data.scheduled_activation_at ?? null : null,
    support_enabled,
    support_name: support_enabled ? data.support_name.trim() : null,
    support_price_eur: support_enabled ? Number(data.support_price_eur) : null
  };
});
var productUpdateSchema = z2.object({
  slug: slugSchema.optional(),
  name: z2.string().trim().min(1).max(120).optional(),
  label: z2.string().trim().min(1).max(200).optional(),
  width_cm: z2.coerce.number().positive().max(999).optional(),
  height_cm: z2.coerce.number().positive().max(999).optional(),
  price_eur: z2.coerce.number().positive().max(99999).optional(),
  discount_percent: z2.coerce.number().min(0).max(100).optional(),
  quantity: z2.coerce.number().nonnegative().max(999999).optional(),
  image_urls: z2.array(imageUrlSchema).min(1).max(20).optional(),
  story: z2.string().trim().min(1).max(5e3).optional(),
  tags: z2.array(z2.string().trim().min(1).max(60)).optional(),
  is_active: z2.boolean().optional(),
  status: productStatusSchema.optional(),
  scheduled_activation_at: z2.string().datetime({ offset: true }).nullable().optional(),
  support_enabled: z2.boolean().optional(),
  support_name: z2.string().trim().max(120).nullable().optional(),
  support_price_eur: z2.coerce.number().min(0).max(99999).nullable().optional()
}).refine((data) => Object.keys(data).length > 0, "At least one field is required.").superRefine((data, ctx) => {
  if (data.support_enabled === true) {
    if (data.support_name != null && data.support_name.trim().length === 0) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["support_name"],
        message: "Support name is required when support is enabled."
      });
    }
  }
}).transform((data) => {
  const next = { ...data };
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
  } else if (data.is_active !== void 0) {
    next.status = data.is_active ? "active" : "inactive";
    next.scheduled_activation_at = null;
  }
  return next;
});
productsRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase.from("products").select("*").order("created_at", { ascending: false });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ products: data });
});
productsRouter.get("/:id", async (req, res) => {
  const { data, error } = await supabase.from("products").select("*").eq("id", req.params.id).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ product: data });
});
productsRouter.post("/", async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const { data, error } = await supabase.from("products").insert(parsed.data).select("*").single();
  if (error) {
    const message = error.code === "23505" ? "A product with this slug already exists." : error.message;
    res.status(error.code === "23505" ? 409 : 500).json({ error: message });
    return;
  }
  res.status(201).json({ product: data });
});
productsRouter.put("/:id", async (req, res) => {
  const parsed = productUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const { data, error } = await supabase.from("products").update(parsed.data).eq("id", req.params.id).select("*").maybeSingle();
  if (error) {
    const message = error.code === "23505" ? "A product with this slug already exists." : error.message;
    res.status(error.code === "23505" ? 409 : 500).json({ error: message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ product: data });
});
productsRouter.patch("/:id/active", async (req, res) => {
  const parsed = z2.object({ is_active: z2.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "is_active must be a boolean." });
    return;
  }
  const { data, error } = await supabase.from("products").update({
    is_active: parsed.data.is_active,
    status: parsed.data.is_active ? "active" : "inactive",
    scheduled_activation_at: null
  }).eq("id", req.params.id).select("*").maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ product: data });
});
productsRouter.patch("/:id/status", async (req, res) => {
  const parsed = z2.object({ status: productStatusSchema }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "status must be active, inactive, or coming_soon." });
    return;
  }
  const { data, error } = await supabase.from("products").update({
    status: parsed.data.status,
    is_active: parsed.data.status !== "inactive",
    ...parsed.data.status === "coming_soon" ? {} : { scheduled_activation_at: null }
  }).eq("id", req.params.id).select("*").maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ product: data });
});
productsRouter.delete("/:id", async (req, res) => {
  const { error, count } = await supabase.from("products").delete({ count: "exact" }).eq("id", req.params.id);
  if (error) {
    const linkedToPromoEligibility = error.code === "23503" && error.message.includes("discount_products");
    res.status(linkedToPromoEligibility ? 409 : 500).json({
      error: linkedToPromoEligibility ? "This product is used by a promo code's product eligibility. Remove it from that promo code before deleting the product." : error.message
    });
    return;
  }
  if (!count) {
    res.status(404).json({ error: "Product not found." });
    return;
  }
  res.json({ ok: true });
});

// server/routes/orders.ts
import { Router as Router3 } from "express";
import { z as z3 } from "zod";
var ordersRouter = Router3();
ordersRouter.use(requireAuth);
var ORDER_STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"];
var orderItemSchema = z3.object({
  slug: z3.string().trim().min(1).max(60),
  qty: z3.coerce.number().int().min(1).max(99),
  unit_price_tnd: z3.coerce.number().nonnegative(),
  line_total_tnd: z3.coerce.number().nonnegative(),
  with_support: z3.boolean().optional(),
  support_qty: z3.coerce.number().int().min(0).optional(),
  without_support_qty: z3.coerce.number().int().min(0).optional(),
  support_name: z3.string().trim().max(120).nullable().optional(),
  support_unit_price_tnd: z3.coerce.number().nonnegative().optional(),
  is_pre_order: z3.boolean().optional()
}).refine((item) => (item.support_qty ?? (item.with_support ? item.qty : 0)) <= item.qty, {
  message: "Support quantity cannot exceed total quantity.",
  path: ["support_qty"]
});
var orderSchema = z3.object({
  order_ref: z3.string().trim().min(1).max(40),
  customer_name: z3.string().trim().min(1).max(120),
  email: z3.string().trim().email().max(255),
  phone: z3.string().trim().min(4).max(40),
  city: z3.string().trim().min(1).max(120),
  address: z3.string().trim().min(1).max(500),
  notes: z3.string().trim().max(1e3).nullable().optional(),
  items: z3.array(orderItemSchema).min(1).max(20),
  total: z3.coerce.number().nonnegative(),
  delivery_fee: z3.coerce.number().nonnegative().default(0),
  promo_code: z3.string().trim().max(40).nullable().optional(),
  discount_percent: z3.coerce.number().min(0).max(100).nullable().optional(),
  discount_amount: z3.coerce.number().nonnegative().default(0),
  currency: z3.string().trim().min(1).max(10).default("TND"),
  status: z3.enum(ORDER_STATUSES).default("pending")
});
var orderUpdateSchema = orderSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "At least one field is required."
);
ordersRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ orders: data });
});
ordersRouter.get("/:id", async (req, res) => {
  const { data, error } = await supabase.from("orders").select("*").eq("id", req.params.id).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Order not found." });
    return;
  }
  res.json({ order: data });
});
ordersRouter.post("/", async (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const payload = {
    ...parsed.data,
    notes: parsed.data.notes ?? null
  };
  const { data, error } = await supabase.from("orders").insert(payload).select("*").single();
  if (error) {
    const message = error.code === "23505" ? "An order with this reference already exists." : error.message;
    res.status(error.code === "23505" ? 409 : 500).json({ error: message });
    return;
  }
  res.status(201).json({ order: data });
});
ordersRouter.put("/:id", async (req, res) => {
  const parsed = orderUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const payload = {
    ...parsed.data,
    notes: parsed.data.notes === void 0 ? void 0 : parsed.data.notes ?? null
  };
  const { data, error } = await supabase.from("orders").update(payload).eq("id", req.params.id).select("*").maybeSingle();
  if (error) {
    const message = error.code === "23505" ? "An order with this reference already exists." : error.message;
    res.status(error.code === "23505" ? 409 : 500).json({ error: message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Order not found." });
    return;
  }
  res.json({ order: data });
});
ordersRouter.delete("/:id", async (req, res) => {
  const { error, count } = await supabase.from("orders").delete({ count: "exact" }).eq("id", req.params.id);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!count) {
    res.status(404).json({ error: "Order not found." });
    return;
  }
  res.json({ ok: true });
});

// server/routes/pre-orders.ts
import { Router as Router4 } from "express";
var preOrdersRouter = Router4();
preOrdersRouter.use(requireAuth);
preOrdersRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase.from("pre_orders").select("*").order("created_at", { ascending: false });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ preOrders: data });
});
preOrdersRouter.get("/:id", async (req, res) => {
  const { data, error } = await supabase.from("pre_orders").select("*").eq("id", req.params.id).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Pre-order not found." });
    return;
  }
  res.json({ preOrder: data });
});
preOrdersRouter.delete("/:id", async (req, res) => {
  const { error } = await supabase.from("pre_orders").delete().eq("id", req.params.id);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});
preOrdersRouter.post("/:id/activate", async (req, res) => {
  const preOrderId = req.params.id;
  try {
    const { data: preOrder, error: preOrderError } = await supabase.from("pre_orders").select("*").eq("id", preOrderId).maybeSingle();
    if (preOrderError) {
      res.status(500).json({ error: preOrderError.message });
      return;
    }
    if (!preOrder) {
      res.status(404).json({ error: "Pre-order not found." });
      return;
    }
    const orderRef = preOrder.pre_order_ref.replace(/^PO-/, "OR-");
    const orderData = {
      order_ref: orderRef,
      customer_name: preOrder.customer_name,
      email: preOrder.email,
      phone: preOrder.phone,
      city: preOrder.city,
      address: preOrder.address,
      notes: preOrder.notes,
      items: preOrder.items,
      total: preOrder.total,
      delivery_fee: preOrder.delivery_fee,
      currency: preOrder.currency,
      status: "confirmed"
    };
    const { data: insertedOrder, error: orderError } = await supabase.from("orders").insert(orderData).select("*").single();
    let newOrder = insertedOrder;
    if (orderError) {
      if (orderError.code !== "23505") {
        res.status(500).json({ error: orderError.message });
        return;
      }
      const { data: existingOrder, error: existingOrderError } = await supabase.from("orders").select("*").eq("order_ref", orderRef).maybeSingle();
      if (existingOrderError) {
        res.status(500).json({ error: existingOrderError.message });
        return;
      }
      if (!existingOrder || existingOrder.email !== preOrder.email || JSON.stringify(existingOrder.items) !== JSON.stringify(preOrder.items)) {
        res.status(409).json({ error: "An order with this reference already exists." });
        return;
      }
      newOrder = existingOrder;
    }
    const { error: deleteError } = await supabase.from("pre_orders").delete().eq("id", preOrderId);
    if (deleteError) {
      res.status(500).json({
        error: "Order was created, but the pre-order could not be removed. Retry activation."
      });
      return;
    }
    res.json({ ok: true, order: newOrder });
  } catch (err) {
    console.error("Pre-order activation failed:", err);
    res.status(500).json({ error: "Failed to activate pre-order." });
  }
});

// server/routes/messages.ts
import { Router as Router5 } from "express";
var messagesRouter = Router5();
messagesRouter.use(requireAuth);
messagesRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase.from("contact_messages").select("*").order("created_at", { ascending: false });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ messages: data });
});
messagesRouter.get("/:id", async (req, res) => {
  const { data, error } = await supabase.from("contact_messages").select("*").eq("id", req.params.id).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Message not found." });
    return;
  }
  res.json({ message: data });
});
messagesRouter.delete("/:id", async (req, res) => {
  const { error, count } = await supabase.from("contact_messages").delete({ count: "exact" }).eq("id", req.params.id);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!count) {
    res.status(404).json({ error: "Message not found." });
    return;
  }
  res.json({ ok: true });
});

// server/routes/settings.ts
import { Router as Router6 } from "express";
import { z as z4 } from "zod";
var settingsRouter = Router6();
settingsRouter.use(requireAuth);
var settingsSchema = z4.object({
  delivery_fee_tnd: z4.coerce.number().min(0).max(99999)
});
settingsRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase.from("site_settings").select("*").eq("id", 1).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    const { data: created, error: insertError } = await supabase.from("site_settings").insert({ id: 1, delivery_fee_tnd: 8 }).select("*").single();
    if (insertError) {
      res.status(500).json({ error: insertError.message });
      return;
    }
    res.json({ settings: created });
    return;
  }
  res.json({ settings: data });
});
settingsRouter.put("/", async (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const { data, error } = await supabase.from("site_settings").upsert({ id: 1, delivery_fee_tnd: parsed.data.delivery_fee_tnd }).select("*").single();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ settings: data });
});

// server/routes/sales.ts
import { Router as Router7 } from "express";
import { z as z5 } from "zod";

// server/lib/order-revenue.ts
function safeNumber(value) {
  const number = Number(value);
  return !Number.isFinite(number) || number < 0 ? 0 : number;
}
function countsAsRevenue(status) {
  return status !== "cancelled";
}
function lineRevenue(item) {
  const lineTotal = safeNumber(item.line_total_tnd);
  if (lineTotal > 0) return lineTotal;
  const quantity = safeNumber(item.qty);
  const unit = safeNumber(item.unit_price_tnd);
  const support = item.with_support ? safeNumber(item.support_unit_price_tnd) : 0;
  return (unit + support) * quantity;
}
function orderRevenue(order) {
  const total = safeNumber(order.total);
  if (total > 0) return total;
  return (order.items ?? []).reduce((sum, item) => sum + lineRevenue(item), 0) + safeNumber(order.delivery_fee);
}

// server/lib/sales-stats.ts
var COMPLETED_STATUSES = /* @__PURE__ */ new Set(["confirmed", "shipped", "delivered", "completed"]);
var PENDING_STATUSES = /* @__PURE__ */ new Set(["pending", "processing"]);
function safeNumber2(value) {
  const number = Number(value);
  return !Number.isFinite(number) || number < 0 ? 0 : number;
}
function getStatusBucket(status) {
  if (status === "cancelled") return "cancelled";
  if (PENDING_STATUSES.has(status)) return "pending";
  if (COMPLETED_STATUSES.has(status)) return "completed";
  return "pending";
}
function lineRevenue2(item) {
  const lineTotal = safeNumber2(item.line_total_tnd);
  if (lineTotal > 0) return lineTotal;
  const quantity = safeNumber2(item.qty);
  const unit = safeNumber2(item.unit_price_tnd);
  const support = item.with_support ? safeNumber2(item.support_unit_price_tnd) : 0;
  return (unit + support) * quantity;
}
function lineQuantity(item) {
  return Math.max(0, Math.floor(safeNumber2(item.qty)));
}
function periodKey(iso, granularity) {
  const date = new Date(iso);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return granularity === "yearly" ? String(year) : granularity === "monthly" ? `${year}-${month}` : `${year}-${month}-${day}`;
}
function periodLabel(key, granularity) {
  if (granularity === "yearly") return key;
  const parts = key.split("-");
  const date = granularity === "monthly" ? new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, 1)) : new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return date.toLocaleDateString("en-GB", granularity === "monthly" ? { month: "short", year: "numeric", timeZone: "UTC" } : { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}
function fillSeries(points, from, to, granularity) {
  const result = [];
  const cursor = new Date(from);
  const end = new Date(to);
  if (granularity === "daily") {
    cursor.setUTCHours(0, 0, 0, 0);
    end.setUTCHours(0, 0, 0, 0);
  } else if (granularity === "monthly") {
    cursor.setUTCDate(1);
    cursor.setUTCHours(0, 0, 0, 0);
    end.setUTCDate(1);
    end.setUTCHours(0, 0, 0, 0);
  } else {
    cursor.setUTCMonth(0, 1);
    cursor.setUTCHours(0, 0, 0, 0);
    end.setUTCMonth(0, 1);
    end.setUTCHours(0, 0, 0, 0);
  }
  while (cursor <= end) {
    const period = periodKey(cursor.toISOString(), granularity);
    result.push({ period, label: periodLabel(period, granularity), ...points.get(period) ?? { revenue: 0, orders: 0 } });
    if (granularity === "daily") cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (granularity === "monthly") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
  }
  return result;
}
function computeSalesStats(orders, productNames, from, to, granularity) {
  const revenueOrders = orders.filter((order) => countsAsRevenue(order.status));
  const currency = revenueOrders.find((order) => order.currency)?.currency ?? orders.find((order) => order.currency)?.currency ?? "TND";
  let totalRevenue = 0;
  let productsSold = 0;
  const ordersByStatus = { completed: 0, pending: 0, cancelled: 0 };
  const seriesMap = /* @__PURE__ */ new Map();
  const productMap = /* @__PURE__ */ new Map();
  for (const order of orders) ordersByStatus[getStatusBucket(order.status)] += 1;
  for (const order of revenueOrders) {
    const revenue = orderRevenue(order);
    totalRevenue += revenue;
    const period = periodKey(order.created_at, granularity);
    const bucket = seriesMap.get(period) ?? { revenue: 0, orders: 0 };
    bucket.revenue += revenue;
    bucket.orders += 1;
    seriesMap.set(period, bucket);
    for (const item of order.items ?? []) {
      const quantity = lineQuantity(item);
      productsSold += quantity;
      const slug = item.slug?.trim();
      if (!slug) continue;
      const existing = productMap.get(slug) ?? { quantity: 0, revenue: 0 };
      existing.quantity += quantity;
      existing.revenue += lineRevenue2(item);
      productMap.set(slug, existing);
    }
  }
  const orderCount = revenueOrders.length;
  const topProducts = [...productMap.entries()].map(([slug, stats]) => ({ slug, name: productNames.get(slug) ?? slug, quantity: stats.quantity, revenue: stats.revenue })).sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, 10);
  return { summary: { totalRevenue, orderCount, averageOrderValue: orderCount > 0 ? totalRevenue / orderCount : 0, productsSold, currency }, ordersByStatus, revenueSeries: fillSeries(seriesMap, from, to, granularity), topProducts, recentOrders: orders.slice(0, 10).map((order) => ({ id: order.id, order_ref: order.order_ref, customer_name: order.customer_name, total: orderRevenue(order), currency: order.currency || currency, status: order.status, created_at: order.created_at })) };
}

// server/routes/sales.ts
var salesRouter = Router7();
salesRouter.use(requireAuth);
var querySchema = z5.object({ from: z5.string().datetime({ offset: true }), to: z5.string().datetime({ offset: true }), granularity: z5.enum(["daily", "monthly", "yearly"]).default("daily") });
salesRouter.get("/", async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const from = new Date(parsed.data.from);
  const to = new Date(parsed.data.to);
  if (from >= to) {
    res.status(400).json({ error: "Invalid date range: 'from' must be before 'to'." });
    return;
  }
  const { data: orders, error: ordersError } = await supabase.from("orders").select("id, order_ref, customer_name, total, delivery_fee, currency, status, created_at, items").gte("created_at", from.toISOString()).lte("created_at", to.toISOString()).order("created_at", { ascending: false });
  if (ordersError) {
    res.status(500).json({ error: ordersError.message });
    return;
  }
  const { data: products, error: productsError } = await supabase.from("products").select("slug, name");
  if (productsError) {
    res.status(500).json({ error: productsError.message });
    return;
  }
  const productNames = new Map((products ?? []).map((product) => [product.slug, product.name]));
  const stats = computeSalesStats(orders ?? [], productNames, from, to, parsed.data.granularity);
  res.json({ stats });
});

// server/routes/expenses.ts
import { Router as Router8 } from "express";
import multer from "multer";
import { z as z6 } from "zod";

// server/lib/company-info.ts
async function loadCompanyInfo() {
  const { data } = await supabase.from("site_settings").select("*").eq("id", 1).maybeSingle();
  const row = data;
  return {
    name: row?.company_name?.trim() || "HOUSE OF FLAGS",
    address: row?.company_address?.trim() || null,
    email: row?.company_email?.trim() || "houseofflagstn@gmail.com",
    phone: row?.company_phone?.trim() || "+216 53 069 199",
    logoUrl: resolveLogoUrl(row?.company_logo_url)
  };
}
function resolveLogoUrl(path2) {
  const value = path2?.trim();
  if (!value) return `${env.storefrontUrl.replace(/\/$/, "")}/favicon.ico`;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/")) return `${env.storefrontUrl.replace(/\/$/, "")}${value}`;
  return value;
}

// server/lib/money.ts
function roundMoney(value, decimals = 3) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
function parseMoney(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return roundMoney(number);
}

// server/lib/expense-amounts.ts
function computeExpenseAmounts(input) {
  const amount_ht = parseMoney(input.amount_ht);
  if (!input.vat_enabled) {
    return {
      amount_ht,
      vat_rate: null,
      vat_amount: 0,
      amount_ttc: amount_ht
    };
  }
  const rate = input.vat_rate == null || input.vat_rate === "" ? null : parseMoney(input.vat_rate);
  if (rate == null || rate <= 0) {
    return {
      amount_ht,
      vat_rate: null,
      vat_amount: 0,
      amount_ttc: amount_ht
    };
  }
  const vat_amount = roundMoney(amount_ht * rate / 100);
  const amount_ttc = roundMoney(amount_ht + vat_amount);
  return { amount_ht, vat_rate: rate, vat_amount, amount_ttc };
}

// server/lib/expense-categories.ts
var EXPENSE_CATEGORIES = [
  "Materials",
  "Fabric",
  "Printing",
  "Supports",
  "Packaging",
  "Delivery",
  "Advertising",
  "Equipment",
  "Software",
  "Maintenance",
  "Office",
  "Services",
  "Other"
];

// server/lib/expense-pdf.ts
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
function formatAmount(value, currency) {
  return `${value.toFixed(3)} ${currency}`;
}
function paymentStatusLabel(status) {
  return status === "paid" ? "Pay\xE9e" : "En attente";
}
async function fetchLogoBytes(url2) {
  try {
    const res = await fetch(url2);
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}
async function buildExpensePdf(expense, company) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const margin = 50;
  let y = 780;
  if (company.logoUrl) {
    const logoBytes = await fetchLogoBytes(company.logoUrl);
    if (logoBytes) {
      try {
        const image = company.logoUrl.toLowerCase().includes(".png") || logoBytes[0] === 137 ? await doc.embedPng(logoBytes) : await doc.embedJpg(logoBytes);
        const dims = image.scale(0.35);
        page.drawImage(image, { x: margin, y: y - dims.height, width: dims.width, height: dims.height });
        y -= dims.height + 16;
      } catch {
      }
    }
  }
  page.drawText(company.name, { x: margin, y, size: 18, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
  y -= 22;
  const contactLines = [company.address, company.email, company.phone].filter(Boolean);
  for (const line of contactLines) {
    page.drawText(line, { x: margin, y, size: 10, font, color: rgb(0.35, 0.35, 0.35) });
    y -= 14;
  }
  y -= 10;
  page.drawText("PI\xC8CE DE D\xC9PENSE / FACTURE FOURNISSEUR", {
    x: margin,
    y,
    size: 12,
    font: fontBold,
    color: rgb(0.15, 0.15, 0.15)
  });
  y -= 28;
  const rows = [
    ["R\xE9f\xE9rence", expense.invoice_number?.trim() || "\u2014"],
    ["Fournisseur", expense.supplier_name?.trim() || "\u2014"],
    ["Date de paiement", expense.payment_date],
    ["Titre", expense.title],
    ["Cat\xE9gorie", expense.category],
    ["Statut paiement", paymentStatusLabel(expense.payment_status)]
  ];
  if (expense.description?.trim()) {
    rows.push(["Description", expense.description.trim()]);
  }
  for (const [label, value] of rows) {
    page.drawText(`${label}:`, { x: margin, y, size: 10, font: fontBold });
    page.drawText(value.length > 70 ? `${value.slice(0, 67)}\u2026` : value, {
      x: margin + 130,
      y,
      size: 10,
      font,
      maxWidth: 380
    });
    y -= 18;
  }
  y -= 12;
  page.drawLine({ start: { x: margin, y }, end: { x: 545, y }, thickness: 1, color: rgb(0.85, 0.85, 0.85) });
  y -= 24;
  const amounts = [
    ["Montant HT", formatAmount(Number(expense.amount_ht), expense.currency)],
    [
      "TVA",
      expense.vat_rate != null && Number(expense.vat_rate) > 0 ? `${formatAmount(Number(expense.vat_amount), expense.currency)} (${expense.vat_rate} %)` : formatAmount(0, expense.currency)
    ],
    ["Montant TTC", formatAmount(Number(expense.amount_ttc), expense.currency)]
  ];
  for (const [label, value] of amounts) {
    page.drawText(label, { x: margin, y, size: 11, font: fontBold });
    page.drawText(value, { x: 400, y, size: 11, font });
    y -= 20;
  }
  if (expense.notes?.trim()) {
    y -= 10;
    page.drawText("Notes", { x: margin, y, size: 10, font: fontBold });
    y -= 16;
    page.drawText(expense.notes.trim(), { x: margin, y, size: 10, font, maxWidth: 495, lineHeight: 14 });
  }
  if (expense.status === "voided") {
    page.drawText("ANNUL\xC9E / VOIDED", {
      x: margin,
      y: 60,
      size: 14,
      font: fontBold,
      color: rgb(0.75, 0.1, 0.1)
    });
  }
  page.drawText(`Document g\xE9n\xE9r\xE9 le ${(/* @__PURE__ */ new Date()).toLocaleDateString("fr-FR")}`, {
    x: margin,
    y: 40,
    size: 8,
    font,
    color: rgb(0.5, 0.5, 0.5)
  });
  return doc.save();
}

// server/routes/expenses.ts
var expensesRouter = Router8();
expensesRouter.use(requireAuth);
var ATTACHMENT_BUCKET = "expense-attachments";
var upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});
var categorySchema = z6.enum(EXPENSE_CATEGORIES);
var paymentStatusSchema = z6.enum(["paid", "pending"]);
var expenseBodySchema = z6.object({
  invoice_number: z6.string().trim().max(80).nullable().optional(),
  supplier_name: z6.string().trim().max(200).nullable().optional(),
  title: z6.string().trim().min(1).max(200),
  description: z6.string().trim().max(5e3).nullable().optional(),
  category: categorySchema,
  payment_date: z6.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Payment date must be YYYY-MM-DD."),
  payment_status: paymentStatusSchema.default("pending"),
  amount_ht: z6.coerce.number().nonnegative(),
  vat_enabled: z6.boolean().default(false),
  vat_rate: z6.coerce.number().min(0).max(100).nullable().optional(),
  currency: z6.string().trim().min(1).max(10).default("TND"),
  notes: z6.string().trim().max(2e3).nullable().optional()
});
var expenseUpdateSchema = expenseBodySchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: "At least one field is required."
});
var listQuerySchema = z6.object({
  from: z6.string().datetime({ offset: true }),
  to: z6.string().datetime({ offset: true }),
  page: z6.coerce.number().int().min(1).default(1),
  pageSize: z6.coerce.number().int().min(1).max(100).default(25),
  q: z6.string().trim().max(200).optional()
});
var dashboardQuerySchema = z6.object({
  from: z6.string().datetime({ offset: true }),
  to: z6.string().datetime({ offset: true })
});
function isoRangeToDates(fromIso, toIso) {
  return {
    fromDate: fromIso.slice(0, 10),
    toDate: toIso.slice(0, 10)
  };
}
function escapeIlike(value) {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}
function toExpensePayload(parsed) {
  const amounts = computeExpenseAmounts({
    amount_ht: parsed.amount_ht,
    vat_enabled: parsed.vat_enabled,
    vat_rate: parsed.vat_rate
  });
  return {
    invoice_number: parsed.invoice_number?.trim() || null,
    supplier_name: parsed.supplier_name?.trim() || null,
    title: parsed.title.trim(),
    description: parsed.description?.trim() || null,
    category: parsed.category,
    payment_date: parsed.payment_date,
    payment_status: parsed.payment_status,
    amount_ht: amounts.amount_ht,
    vat_rate: amounts.vat_rate,
    vat_amount: amounts.vat_amount,
    amount_ttc: amounts.amount_ttc,
    currency: parsed.currency.trim() || "TND",
    notes: parsed.notes?.trim() || null
  };
}
expensesRouter.get("/categories", (_req, res) => {
  res.json({ categories: EXPENSE_CATEGORIES });
});
expensesRouter.get("/dashboard", async (req, res) => {
  const parsed = dashboardQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const from = new Date(parsed.data.from);
  const to = new Date(parsed.data.to);
  if (from >= to) {
    res.status(400).json({ error: "Invalid date range: 'from' must be before 'to'." });
    return;
  }
  const { data, error } = await supabase.rpc("get_billing_dashboard", {
    p_from: from.toISOString(),
    p_to: to.toISOString()
  });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ dashboard: data });
});
expensesRouter.get("/", async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const { fromDate, toDate } = isoRangeToDates(parsed.data.from, parsed.data.to);
  const offset = (parsed.data.page - 1) * parsed.data.pageSize;
  const end = offset + parsed.data.pageSize - 1;
  let query = supabase.from("expenses").select(
    "id, invoice_number, supplier_name, title, description, category, payment_date, amount_ht, vat_rate, vat_amount, amount_ttc, currency, payment_status, attachment_path, notes, status, created_at, updated_at",
    { count: "exact" }
  ).gte("payment_date", fromDate).lte("payment_date", toDate).order("payment_date", { ascending: false }).order("created_at", { ascending: false }).range(offset, end);
  const q = parsed.data.q?.trim();
  if (q) {
    const term = `%${escapeIlike(q)}%`;
    query = query.or(
      `supplier_name.ilike.${term},invoice_number.ilike.${term},title.ilike.${term},description.ilike.${term}`
    );
  }
  const { data, error, count } = await query;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({
    expenses: data ?? [],
    pagination: {
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
      total: count ?? 0,
      totalPages: count ? Math.ceil(count / parsed.data.pageSize) : 0
    }
  });
});
expensesRouter.get("/:id", async (req, res) => {
  const { data, error } = await supabase.from("expenses").select("*").eq("id", req.params.id).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Expense not found." });
    return;
  }
  res.json({ expense: data });
});
expensesRouter.get("/:id/pdf", async (req, res) => {
  const { data, error } = await supabase.from("expenses").select("*").eq("id", req.params.id).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Expense not found." });
    return;
  }
  const company = await loadCompanyInfo();
  const pdf = await buildExpensePdf(data, company);
  const filename = `depense-${data.invoice_number?.trim() || data.id.slice(0, 8)}.pdf`;
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(Buffer.from(pdf));
});
expensesRouter.get("/:id/attachment-url", async (req, res) => {
  const { data, error } = await supabase.from("expenses").select("attachment_path").eq("id", req.params.id).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data?.attachment_path) {
    res.status(404).json({ error: "No attachment for this expense." });
    return;
  }
  const { data: signed, error: signError } = await supabase.storage.from(ATTACHMENT_BUCKET).createSignedUrl(data.attachment_path, 3600);
  if (signError) {
    res.status(500).json({ error: signError.message });
    return;
  }
  res.json({ url: signed.signedUrl });
});
expensesRouter.post("/", async (req, res) => {
  const parsed = expenseBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const payload = toExpensePayload(parsed.data);
  const { data, error } = await supabase.from("expenses").insert(payload).select("*").single();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.status(201).json({ expense: data });
});
expensesRouter.put("/:id", async (req, res) => {
  const { data: existing, error: loadError } = await supabase.from("expenses").select("status").eq("id", req.params.id).maybeSingle();
  if (loadError) {
    res.status(500).json({ error: loadError.message });
    return;
  }
  if (!existing) {
    res.status(404).json({ error: "Expense not found." });
    return;
  }
  if (existing.status === "voided") {
    res.status(409).json({ error: "Voided expenses cannot be edited." });
    return;
  }
  const parsed = expenseUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const { data: current, error: currentError } = await supabase.from("expenses").select("*").eq("id", req.params.id).single();
  if (currentError) {
    res.status(500).json({ error: currentError.message });
    return;
  }
  const base = current;
  const vatEnabled = parsed.data.vat_enabled !== void 0 ? parsed.data.vat_enabled : base.vat_rate != null && Number(base.vat_rate) > 0;
  const amountHt = parsed.data.amount_ht !== void 0 ? parsed.data.amount_ht : Number(base.amount_ht);
  const vatRate = parsed.data.vat_rate !== void 0 ? parsed.data.vat_rate : base.vat_rate;
  const amounts = computeExpenseAmounts({
    amount_ht: amountHt,
    vat_enabled: vatEnabled,
    vat_rate: vatRate
  });
  const payload = {};
  if (parsed.data.invoice_number !== void 0) payload.invoice_number = parsed.data.invoice_number?.trim() || null;
  if (parsed.data.supplier_name !== void 0) payload.supplier_name = parsed.data.supplier_name?.trim() || null;
  if (parsed.data.title !== void 0) payload.title = parsed.data.title.trim();
  if (parsed.data.description !== void 0) payload.description = parsed.data.description?.trim() || null;
  if (parsed.data.category !== void 0) payload.category = parsed.data.category;
  if (parsed.data.payment_date !== void 0) payload.payment_date = parsed.data.payment_date;
  if (parsed.data.payment_status !== void 0) payload.payment_status = parsed.data.payment_status;
  if (parsed.data.currency !== void 0) payload.currency = parsed.data.currency.trim() || "TND";
  if (parsed.data.notes !== void 0) payload.notes = parsed.data.notes?.trim() || null;
  if (parsed.data.amount_ht !== void 0 || parsed.data.vat_enabled !== void 0 || parsed.data.vat_rate !== void 0) {
    payload.amount_ht = amounts.amount_ht;
    payload.vat_rate = amounts.vat_rate;
    payload.vat_amount = amounts.vat_amount;
    payload.amount_ttc = amounts.amount_ttc;
  }
  const { data, error } = await supabase.from("expenses").update(payload).eq("id", req.params.id).select("*").maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Expense not found." });
    return;
  }
  res.json({ expense: data });
});
expensesRouter.patch("/:id/void", async (req, res) => {
  const { data, error } = await supabase.from("expenses").update({ status: "voided" }).eq("id", req.params.id).eq("status", "active").select("*").maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Expense not found or already voided." });
    return;
  }
  res.json({ expense: data });
});
expensesRouter.post("/:id/attachment", upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: "File is required." });
    return;
  }
  const { data: existing, error: loadError } = await supabase.from("expenses").select("id, status").eq("id", req.params.id).maybeSingle();
  if (loadError) {
    res.status(500).json({ error: loadError.message });
    return;
  }
  if (!existing) {
    res.status(404).json({ error: "Expense not found." });
    return;
  }
  if (existing.status === "voided") {
    res.status(409).json({ error: "Voided expenses cannot be updated." });
    return;
  }
  const safeName = file.originalname.replace(/[^\w.\-]+/g, "_").slice(0, 120);
  const path2 = `${req.params.id}/${Date.now()}-${safeName}`;
  const { error: uploadError } = await supabase.storage.from(ATTACHMENT_BUCKET).upload(path2, file.buffer, {
    contentType: file.mimetype || "application/octet-stream",
    upsert: false
  });
  if (uploadError) {
    res.status(500).json({ error: uploadError.message });
    return;
  }
  const { data, error } = await supabase.from("expenses").update({ attachment_path: path2 }).eq("id", req.params.id).select("*").single();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ expense: data });
});

// server/routes/discounts.ts
import { Router as Router9 } from "express";
import { z as z7 } from "zod";
var discountsRouter = Router9();
discountsRouter.use(requireAuth);
var promoCodeSchema = z7.string().trim().min(1).max(40).regex(/^[A-Za-z0-9-]+$/, "Code must contain only letters, numbers, and hyphens.").transform((value) => value.toUpperCase());
var discountSchema = z7.object({
  code: promoCodeSchema,
  discount_type: z7.enum(["percentage", "fixed"]).default("percentage"),
  discount_value: z7.coerce.number().positive(),
  starts_at: z7.string().datetime({ offset: true }).nullable().optional(),
  expires_at: z7.string().datetime({ offset: true }).nullable().optional(),
  usage_limit: z7.coerce.number().int().positive().nullable().optional(),
  max_uses_per_customer: z7.coerce.number().int().positive().nullable().optional(),
  collaborator_id: z7.string().uuid().nullable().optional(),
  product_ids: z7.array(z7.string().uuid()).max(100).default([]),
  is_public: z7.boolean().default(false),
  is_active: z7.boolean().default(true)
}).superRefine((value, ctx) => {
  if (value.is_public && value.discount_type !== "percentage") {
    ctx.addIssue({ code: z7.ZodIssueCode.custom, path: ["discount_type"], message: "Public campaigns must use percentage discounts." });
  }
  if (value.is_public && value.product_ids.length > 0) {
    ctx.addIssue({ code: z7.ZodIssueCode.custom, path: ["product_ids"], message: "Public campaigns must apply to all products." });
  }
  if (value.discount_type === "percentage" && value.discount_value > 100) {
    ctx.addIssue({
      code: z7.ZodIssueCode.custom,
      path: ["discount_value"],
      message: "Percentage discounts cannot exceed 100."
    });
  }
  if (value.starts_at && value.expires_at && value.expires_at <= value.starts_at) {
    ctx.addIssue({
      code: z7.ZodIssueCode.custom,
      path: ["expires_at"],
      message: "Expiration must be later than the start date."
    });
  }
});
var discountUpdateSchema = z7.object({
  code: promoCodeSchema.optional(),
  discount_type: z7.enum(["percentage", "fixed"]).optional(),
  discount_value: z7.coerce.number().positive().optional(),
  starts_at: z7.string().datetime({ offset: true }).nullable().optional(),
  expires_at: z7.string().datetime({ offset: true }).nullable().optional(),
  usage_limit: z7.coerce.number().int().positive().nullable().optional(),
  max_uses_per_customer: z7.coerce.number().int().positive().nullable().optional(),
  collaborator_id: z7.string().uuid().nullable().optional(),
  product_ids: z7.array(z7.string().uuid()).max(100).optional(),
  is_public: z7.boolean().optional(),
  is_active: z7.boolean().optional()
}).refine((data) => Object.keys(data).length > 0, "At least one field is required.");
function formatDiscountInput(data) {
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
    is_active: data.is_active
  };
}
async function syncDiscountProducts(discountId, productIds) {
  return supabase.rpc("set_discount_products", {
    p_discount_id: discountId,
    p_product_ids: productIds
  });
}
async function recordCollaboratorPromoActivity(collaboratorId, title, description) {
  if (!collaboratorId) return null;
  const { error } = await supabase.from("collaborator_activities").insert({
    collaborator_id: collaboratorId,
    activity_type: "promo_code",
    title,
    description
  });
  return error;
}
discountsRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase.from("discounts").select("*").order("created_at", { ascending: false });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ discounts: data });
});
discountsRouter.get("/:id", async (req, res) => {
  const { data, error } = await supabase.from("discounts").select("*").eq("id", req.params.id).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }
  const { data: links, error: linksError } = await supabase.from("discount_products").select("product_id").eq("discount_id", req.params.id);
  if (linksError) {
    res.status(500).json({ error: linksError.message });
    return;
  }
  res.json({
    discount: {
      ...data,
      product_ids: (links ?? []).map((link) => link.product_id)
    }
  });
});
discountsRouter.post("/", async (req, res) => {
  const parsed = discountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const { product_ids } = parsed.data;
  const { data, error } = await supabase.from("discounts").insert(formatDiscountInput(parsed.data)).select("*").single();
  if (error) {
    const message = error.code === "23505" ? "A discount with this code already exists." : error.message;
    res.status(error.code === "23505" ? 409 : 500).json({ error: message });
    return;
  }
  const { error: productsError } = await syncDiscountProducts(data.id, product_ids);
  if (productsError) {
    const { error: cleanupError } = await supabase.from("discounts").delete().eq("id", data.id);
    res.status(cleanupError ? 500 : 400).json({
      error: cleanupError ? `${productsError.message} Cleanup also failed: ${cleanupError.message}` : productsError.message
    });
    return;
  }
  const activityError = await recordCollaboratorPromoActivity(
    data.collaborator_id,
    "Promo code created",
    `Created promo code ${data.code}${product_ids.length ? ` for ${product_ids.length} selected product${product_ids.length === 1 ? "" : "s"}` : " for all products"}.`
  );
  if (activityError) {
    const { error: cleanupError } = await supabase.from("discounts").delete().eq("id", data.id);
    res.status(500).json({
      error: cleanupError ? `${activityError.message} Cleanup also failed: ${cleanupError.message}` : activityError.message
    });
    return;
  }
  res.status(201).json({ discount: data });
});
discountsRouter.put("/:id", async (req, res) => {
  const parsed = discountUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const { data: current, error: currentError } = await supabase.from("discounts").select("*").eq("id", req.params.id).maybeSingle();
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
  const mergedValue = changes.discount_value ?? (changes.discount_type === void 0 ? current.discount_value : void 0);
  if (mergedValue === void 0) {
    res.status(400).json({
      error: { discount_value: ["A value is required when changing discount type."] }
    });
    return;
  }
  if (mergedType === "percentage" && mergedValue > 100) {
    res.status(400).json({
      error: { discount_value: ["Percentage discounts cannot exceed 100."] }
    });
    return;
  }
  if (changes.is_public && mergedType !== "percentage") {
    res.status(400).json({
      error: { discount_type: ["Public campaigns must use percentage discounts."] }
    });
    return;
  }
  if ((changes.is_public ?? current.is_public) && product_ids && product_ids.length > 0) {
    res.status(400).json({
      error: { product_ids: ["Public campaigns must apply to all products."] }
    });
    return;
  }
  const merged = {
    ...current,
    ...changes,
    discount_type: mergedType,
    discount_value: mergedValue,
    discount_percent: mergedType === "percentage" ? mergedValue : 0
  };
  if (merged.starts_at && merged.expires_at && merged.expires_at <= merged.starts_at) {
    res.status(400).json({
      error: { expires_at: ["Expiration must be later than the start date."] }
    });
    return;
  }
  const { data, error } = await supabase.from("discounts").update({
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
    is_active: merged.is_active
  }).eq("id", req.params.id).select("*").maybeSingle();
  if (error) {
    const message = error.code === "23505" ? "A discount with this code already exists." : error.message;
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
      `Promo code ${data.code} was unassigned.`
    );
    const activityError = await recordCollaboratorPromoActivity(
      data.collaborator_id,
      "Promo code assigned",
      `Promo code ${data.code} was assigned.`
    );
    if (oldActivityError || activityError) {
      res.status(500).json({ error: oldActivityError?.message ?? activityError?.message });
      return;
    }
  } else if (data.collaborator_id && (Object.keys(changes).length > 0 || product_ids !== void 0)) {
    const activityError = await recordCollaboratorPromoActivity(
      data.collaborator_id,
      "Promo code updated",
      `Promo code ${data.code} was updated.`
    );
    if (activityError) {
      res.status(500).json({ error: activityError.message });
      return;
    }
  }
  res.json({ discount: data });
});
discountsRouter.patch("/:id/status", async (req, res) => {
  const parsed = z7.object({ is_active: z7.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    return;
  }
  const { data, error } = await supabase.from("discounts").select("collaborator_id,code,is_active").eq("id", req.params.id).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }
  const { data: updated, error: updateError } = await supabase.from("discounts").update({ is_active: parsed.data.is_active }).eq("id", req.params.id).select("*").maybeSingle();
  if (updateError) {
    res.status(500).json({ error: updateError.message });
    return;
  }
  if (!updated) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }
  const activityError = data.is_active === parsed.data.is_active ? null : await recordCollaboratorPromoActivity(
    data.collaborator_id,
    `Promo code ${parsed.data.is_active ? "activated" : "deactivated"}`,
    `Promo code ${data.code} was ${parsed.data.is_active ? "activated" : "deactivated"}.`
  );
  if (activityError) {
    res.status(500).json({ error: activityError.message });
    return;
  }
  res.json({ discount: updated });
});
discountsRouter.delete("/:id", async (req, res) => {
  const { data: current, error: currentError } = await supabase.from("discounts").select("code,collaborator_id").eq("id", req.params.id).maybeSingle();
  if (currentError) {
    res.status(500).json({ error: currentError.message });
    return;
  }
  if (!current) {
    res.status(404).json({ error: "Discount not found." });
    return;
  }
  const { error, count } = await supabase.from("discounts").delete({ count: "exact" }).eq("id", req.params.id);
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
    `Promo code ${current.code} was deleted.`
  );
  if (activityError) {
    res.status(500).json({ error: activityError.message });
    return;
  }
  res.json({ ok: true });
});

// server/routes/collaborators.ts
import { Router as Router10 } from "express";
import { z as z8 } from "zod";
var collaboratorsRouter = Router10();
collaboratorsRouter.use(requireAuth);
var platforms = ["instagram", "tiktok", "youtube", "facebook", "other"];
var categories = [
  "influencer",
  "content_creator",
  "brand_ambassador",
  "photographer",
  "brand",
  "other"
];
var statuses = ["to_contact", "contacted", "interested", "not_interested"];
var collaborationTypes = [
  "gifted_product",
  "paid_promotion",
  "product_exchange",
  "sponsorship",
  "other"
];
var activityTypes = [
  "contact",
  "follow_up",
  "response",
  "status_change",
  "product",
  "promo_code",
  "agreement",
  "note",
  "other"
];
var optionalText = (max) => z8.string().trim().max(max).nullable().optional();
var dateOnly = z8.string().date().nullable().optional();
var url = z8.string().trim().url().max(500).refine((value) => /^https?:\/\//i.test(value), "Use an http or https URL.").nullable().optional();
var collaboratorFields = z8.object({
  full_name: z8.string().trim().min(1).max(160),
  username: optionalText(100),
  profile_image_url: url,
  email: z8.string().trim().email().max(255).nullable().optional().or(z8.literal("")),
  phone: optionalText(40),
  country: optionalText(100),
  platform: z8.enum(platforms),
  profile_url: url,
  category: z8.enum(categories),
  status: z8.enum(statuses),
  first_contacted_at: dateOnly,
  last_contact_at: dateOnly,
  next_follow_up_at: dateOnly,
  collaboration_type: z8.enum(collaborationTypes),
  description: optionalText(5e3),
  internal_notes: optionalText(1e4),
  deliverables: z8.array(z8.string().trim().min(1).max(200)).max(30),
  budget_tnd: z8.coerce.number().min(0).max(1e7).nullable().optional(),
  start_date: dateOnly,
  end_date: dateOnly
});
var collaboratorPayload = collaboratorFields.extend({
  product_ids: z8.array(z8.string().uuid()).max(100).default([])
});
function validateDateRange(value, ctx) {
  if (value.start_date && value.end_date && value.end_date < value.start_date) {
    ctx.addIssue({
      code: z8.ZodIssueCode.custom,
      path: ["end_date"],
      message: "End date must be on or after the start date."
    });
  }
}
var collaboratorSchema = collaboratorPayload.superRefine(validateDateRange);
var collaboratorUpdateSchema = collaboratorPayload.partial().refine((value) => Object.keys(value).length > 0, "At least one field is required.").superRefine(validateDateRange);
var activitySchema = z8.object({
  activity_type: z8.enum(activityTypes).default("note"),
  title: z8.string().trim().min(1).max(160),
  description: z8.string().trim().max(5e3).nullable().optional(),
  occurred_at: z8.string().datetime({ offset: true }).optional()
});
var collaboratorEmailSchema = z8.object({
  subject: z8.string().trim().min(1).max(140).refine((value) => !/[\r\n]/.test(value)),
  heading: z8.string().trim().min(1).max(160),
  body: z8.string().trim().min(1).max(1e4),
  productIds: z8.array(z8.string().uuid()).max(12).default([]).refine(
    (ids) => new Set(ids).size === ids.length,
    "Products cannot be selected more than once."
  ),
  promoCodeIds: z8.array(z8.string().uuid()).max(12).default([]).refine(
    (ids) => new Set(ids).size === ids.length,
    "Promo codes cannot be selected more than once."
  )
});
function validationError(error) {
  return error.flatten().fieldErrors;
}
function statusTitle(status) {
  return status.replaceAll("_", " ");
}
collaboratorsRouter.get("/dashboard", async (_req, res) => {
  const [collaboratorsResult, activitiesResult] = await Promise.all([
    supabase.from("collaborators").select("id,status,next_follow_up_at,created_at").order("created_at", { ascending: false }),
    supabase.from("collaborator_activities").select(
      "id,collaborator_id,collaborator_name,activity_type,title,description,occurred_at,created_at,collaborator:collaborators(id,full_name)"
    ).order("occurred_at", { ascending: false }).limit(12)
  ]);
  if (collaboratorsResult.error || activitiesResult.error) {
    res.status(500).json({
      error: collaboratorsResult.error?.message ?? activitiesResult.error?.message
    });
    return;
  }
  const collaborators = collaboratorsResult.data ?? [];
  const count = (status) => collaborators.filter((collaborator) => collaborator.status === status).length;
  res.json({
    stats: {
      total: collaborators.length,
      toContact: count("to_contact"),
      contacted: count("contacted"),
      interested: count("interested"),
      notInterested: count("not_interested"),
      overdueFollowUps: collaborators.filter(
        (collaborator) => collaborator.next_follow_up_at != null && collaborator.next_follow_up_at < (/* @__PURE__ */ new Date()).toISOString().slice(0, 10) && collaborator.status !== "not_interested"
      ).length
    },
    recentActivities: activitiesResult.data ?? []
  });
});
collaboratorsRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase.from("collaborators").select("*").order("created_at", { ascending: false });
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
    p_product_ids: product_ids
  });
  if (productsError) {
    const { error: cleanupError } = await supabase.from("collaborators").delete().eq("id", data.id);
    res.status(cleanupError ? 500 : 400).json({
      error: cleanupError ? `${productsError.message} Cleanup also failed: ${cleanupError.message}` : productsError.message
    });
    return;
  }
  const productDescription = product_ids.length ? `${product_ids.length} catalog product${product_ids.length === 1 ? "" : "s"} assigned.` : void 0;
  const { error: activityError } = await supabase.from("collaborator_activities").insert({
    collaborator_id: data.id,
    activity_type: "note",
    title: "Collaborator added",
    description: productDescription
  });
  if (activityError) {
    const { error: cleanupError } = await supabase.from("collaborators").delete().eq("id", data.id);
    res.status(500).json({
      error: cleanupError ? `${activityError.message} Cleanup also failed: ${cleanupError.message}` : activityError.message
    });
    return;
  }
  res.status(201).json({ collaborator: data });
});
collaboratorsRouter.get("/:id", async (req, res) => {
  const idParsed = z8.string().uuid().safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }
  const { data: collaborator, error } = await supabase.from("collaborators").select("*").eq("id", idParsed.data).maybeSingle();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!collaborator) {
    res.status(404).json({ error: "Collaborator not found." });
    return;
  }
  const [productLinks, discounts, activities] = await Promise.all([
    supabase.from("collaborator_products").select(
      "product_id,product:products(id,slug,name,label,price_eur,image_url,image_urls,status,is_active)"
    ).eq("collaborator_id", idParsed.data),
    supabase.from("discounts").select("*").eq("collaborator_id", idParsed.data).order("created_at", { ascending: false }),
    supabase.from("collaborator_activities").select("*").eq("collaborator_id", idParsed.data).order("occurred_at", { ascending: false })
  ]);
  const relationError = productLinks.error ?? discounts.error ?? activities.error;
  if (relationError) {
    res.status(500).json({ error: relationError.message });
    return;
  }
  const discountIds = (discounts.data ?? []).map((discount) => discount.id);
  const discountProducts = discountIds.length ? await supabase.from("discount_products").select("discount_id,product_id,product:products(id,slug,name,image_url,image_urls)").in("discount_id", discountIds) : { data: [], error: null };
  if (discountProducts.error) {
    res.status(500).json({ error: discountProducts.error.message });
    return;
  }
  res.json({
    collaborator,
    products: productLinks.data ?? [],
    discounts: (discounts.data ?? []).map((discount) => ({
      ...discount,
      products: (discountProducts.data ?? []).filter((link) => link.discount_id === discount.id).map((link) => link.product)
    })),
    activities: activities.data ?? []
  });
});
collaboratorsRouter.put("/:id", async (req, res) => {
  const parsedId = z8.string().uuid().safeParse(req.params.id);
  const parsed = collaboratorUpdateSchema.safeParse(req.body);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: validationError(parsed.error) });
    return;
  }
  const { data: existing, error: existingError } = await supabase.from("collaborators").select("status").eq("id", parsedId.data).maybeSingle();
  if (existingError) {
    res.status(500).json({ error: existingError.message });
    return;
  }
  if (!existing) {
    res.status(404).json({ error: "Collaborator not found." });
    return;
  }
  const { product_ids, ...fields } = parsed.data;
  const { data: existingProductLinks, error: existingLinksError } = product_ids ? await supabase.from("collaborator_products").select("product_id").eq("collaborator_id", parsedId.data) : { data: null, error: null };
  if (existingLinksError) {
    res.status(500).json({ error: existingLinksError.message });
    return;
  }
  const productLinksChanged = product_ids !== void 0 && [...product_ids].sort().join(",") !== (existingProductLinks ?? []).map((link) => link.product_id).sort().join(",");
  const { data, error } = await supabase.from("collaborators").update(fields).eq("id", parsedId.data).select("*").maybeSingle();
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
      p_product_ids: product_ids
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
      description: `${product_ids?.length ?? 0} catalog product${product_ids?.length === 1 ? "" : "s"} assigned.`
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
      description: `Previous status: ${statusTitle(existing.status)}.`
    });
    if (activityError) {
      res.status(500).json({ error: activityError.message });
      return;
    }
  }
  res.json({ collaborator: data });
});
collaboratorsRouter.post("/:id/email", async (req, res) => {
  const parsedId = z8.string().uuid().safeParse(req.params.id);
  const parsed = collaboratorEmailSchema.safeParse(req.body);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: validationError(parsed.error) });
    return;
  }
  const { data: collaborator, error: collaboratorError } = await supabase.from("collaborators").select("id, full_name, email").eq("id", parsedId.data).maybeSingle();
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
  const productsResult = parsed.data.productIds.length ? await supabase.from("products").select("id,name,image_url,image_urls").in("id", parsed.data.productIds) : { data: [], error: null };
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
    const product = productsById.get(productId);
    const imagePath = product.image_urls?.[0] || product.image_url;
    let imageUrl = null;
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
      imageUrl
    };
  });
  const promoCodesResult = parsed.data.promoCodeIds.length ? await supabase.from("discounts").select("id,code,discount_type,discount_value,is_active,expires_at").eq("collaborator_id", collaborator.id).in("id", parsed.data.promoCodeIds) : { data: [], error: null };
  if (promoCodesResult.error) {
    res.status(500).json({ error: promoCodesResult.error.message });
    return;
  }
  if ((promoCodesResult.data ?? []).length !== parsed.data.promoCodeIds.length) {
    res.status(400).json({ error: "One or more selected promo codes are not assigned to this collaborator." });
    return;
  }
  const promoCodesById = new Map(
    (promoCodesResult.data ?? []).map((promoCode) => [promoCode.id, promoCode])
  );
  const emailPromoCodes = parsed.data.promoCodeIds.map((promoCodeId) => {
    const promoCode = promoCodesById.get(promoCodeId);
    const value = promoCode.discount_type === "percentage" ? `${Number(promoCode.discount_value)}% off` : `${Math.round(Number(promoCode.discount_value))} TND off`;
    const status = promoCode.is_active ? "Active" : "Inactive";
    const expiration = promoCode.expires_at ? ` \xB7 Expires ${new Date(promoCode.expires_at).toLocaleDateString("en-GB")}` : "";
    return {
      code: promoCode.code,
      description: `${value} \xB7 ${status}${expiration}`
    };
  });
  const { error: sendError } = await supabase.functions.invoke("send-collaborator-email", {
    body: {
      email: collaborator.email,
      customerName: collaborator.full_name,
      ...parsed.data,
      products: emailProducts,
      promoCodes: emailPromoCodes
    }
  });
  if (sendError) {
    console.error("Collaborator email send failed:", sendError.message);
    res.status(502).json({ error: `Email could not be sent: ${sendError.message}` });
    return;
  }
  const occurredAt = (/* @__PURE__ */ new Date()).toISOString();
  const { error: activityError } = await supabase.from("collaborator_activities").insert({
    collaborator_id: collaborator.id,
    activity_type: "contact",
    title: `Email sent: ${parsed.data.subject}`,
    description: `Sent to ${collaborator.email}.`,
    occurred_at: occurredAt
  });
  if (activityError) {
    console.error("Collaborator email activity record failed:", activityError.message);
  }
  let activityRecorded = !activityError;
  if (!activityError) {
    const { error: contactError } = await supabase.from("collaborators").update({ last_contact_at: occurredAt.slice(0, 10) }).eq("id", collaborator.id);
    if (contactError) {
      activityRecorded = false;
      console.error("Collaborator email last-contact update failed:", contactError.message);
    }
  }
  res.json({ ok: true, activityRecorded });
});
collaboratorsRouter.post("/:id/activities", async (req, res) => {
  const parsedId = z8.string().uuid().safeParse(req.params.id);
  const parsed = activitySchema.safeParse(req.body);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: validationError(parsed.error) });
    return;
  }
  const { data, error } = await supabase.from("collaborator_activities").insert({ collaborator_id: parsedId.data, ...parsed.data }).select("*").single();
  if (error) {
    res.status(error.code === "23503" ? 404 : 500).json({ error: error.message });
    return;
  }
  if (["contact", "follow_up", "response"].includes(parsed.data.activity_type)) {
    const { error: contactError } = await supabase.from("collaborators").update({ last_contact_at: data.occurred_at.slice(0, 10) }).eq("id", parsedId.data);
    if (contactError) {
      res.status(500).json({ error: contactError.message });
      return;
    }
  }
  res.status(201).json({ activity: data });
});
collaboratorsRouter.delete("/:id", async (req, res) => {
  const parsedId = z8.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "Invalid collaborator ID." });
    return;
  }
  const { error, count } = await supabase.from("collaborators").delete({ count: "exact" }).eq("id", parsedId.data);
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

// server/routes/image-proxy.ts
import { Router as Router11 } from "express";
var imageProxyRouter = Router11();
imageProxyRouter.use(requireAuth);
function isAllowedExternalImage(url2) {
  if (url2.username || url2.password) return false;
  if (url2.hostname === "i.postimg.cc") {
    return url2.protocol === "https:" && !url2.port;
  }
  const supabaseOrigin = new URL(env.supabaseUrl).origin;
  return url2.origin === supabaseOrigin && url2.pathname.startsWith("/storage/v1/object/public/") && (!env.isProduction || url2.protocol === "https:");
}
function resolveImageUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.startsWith("/")) {
      const base = new URL(env.storefrontUrl);
      const parsed2 = new URL(trimmed, base);
      if (parsed2.origin !== base.origin) return null;
      if (env.isProduction && parsed2.protocol !== "https:") return null;
      return parsed2.toString();
    }
    const parsed = new URL(trimmed);
    return isAllowedExternalImage(parsed) ? parsed.toString() : null;
  } catch {
    return null;
  }
}
imageProxyRouter.get("/", async (req, res) => {
  const rawUrl = typeof req.query.url === "string" ? req.query.url : "";
  const resolved = resolveImageUrl(rawUrl);
  if (!resolved) {
    res.status(400).json({ error: "Invalid or unsupported image URL." });
    return;
  }
  try {
    const response = await fetch(resolved, {
      headers: { Accept: "image/*" },
      redirect: "error",
      signal: AbortSignal.timeout(3e4)
    });
    if (!response.ok) {
      res.status(502).json({ error: `Upstream image request failed (${response.status}).` });
      return;
    }
    const contentType = response.headers.get("content-type") ?? "application/octet-stream";
    if (!contentType.startsWith("image/")) {
      res.status(400).json({ error: "URL did not return an image." });
      return;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > 25 * 1024 * 1024) {
      res.status(413).json({ error: "Image is too large to process (max 25 MB)." });
      return;
    }
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.send(buffer);
  } catch {
    res.status(502).json({ error: "Failed to fetch image." });
  }
});

// server/app.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var root = path.resolve(__dirname, "..");
function createApp(options = {}) {
  const app2 = express();
  app2.set("trust proxy", env.isProduction ? 1 : false);
  app2.use(express.json());
  app2.use(cookieParser());
  app2.get("/api/health", async (_req, res) => {
    const { data, error } = await supabase.from("products").select("id, image_urls, support_enabled").limit(1);
    if (error) {
      console.error("Admin health database check failed:", error.code);
      res.status(503).json({
        ok: false,
        db: "error"
      });
      return;
    }
    res.json({
      ok: true,
      db: "ok",
      schema: {
        image_urls: data !== null,
        support_enabled: data !== null
      }
    });
  });
  app2.use("/api/auth", authRouter);
  app2.use("/api/products", productsRouter);
  app2.use("/api/orders", ordersRouter);
  app2.use("/api/pre-orders", preOrdersRouter);
  app2.use("/api/messages", messagesRouter);
  app2.use("/api/settings", settingsRouter);
  app2.use("/api/sales", salesRouter);
  app2.use("/api/expenses", expensesRouter);
  app2.use("/api/discounts", discountsRouter);
  app2.use("/api/collaborators", collaboratorsRouter);
  app2.use("/api/image-proxy", imageProxyRouter);
  if (options.serveStatic !== false) {
    const dist = path.join(root, "dist");
    app2.use(express.static(dist));
    app2.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(dist, "index.html"));
    });
  }
  return app2;
}

// server/vercel.ts
var app = createApp();
var vercel_default = app;
export {
  vercel_default as default
};
