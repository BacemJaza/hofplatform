import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth";
import { supabase } from "../supabase";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(2048),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(10).max(100) }),
});

notificationsRouter.get("/public-key", (_req, res) => {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY?.trim() || null });
});

notificationsRouter.post("/subscriptions", async (req, res) => {
  const parsed = subscriptionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid push subscription." });
    return;
  }

  const { error } = await supabase.from("admin_push_subscriptions").upsert(
    { endpoint: parsed.data.endpoint, subscription: parsed.data, updated_at: new Date().toISOString() },
    { onConflict: "endpoint" },
  );
  if (error) {
    console.error("Could not save admin push subscription:", error.message);
    res.status(500).json({ error: "Could not save this device for notifications." });
    return;
  }
  res.status(201).json({ ok: true });
});

notificationsRouter.delete("/subscriptions", async (req, res) => {
  const parsed = z.object({ endpoint: z.string().url().max(2048) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid push endpoint." });
    return;
  }
  const { error } = await supabase.from("admin_push_subscriptions").delete().eq("endpoint", parsed.data.endpoint);
  if (error) {
    console.error("Could not remove admin push subscription:", error.message);
    res.status(500).json({ error: "Could not turn off notifications on this device." });
    return;
  }
  res.json({ ok: true });
});
