import { createHmac } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { env } from "../env";
import { supabase } from "../supabase";
import {
  checkAccessCode,
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  verifySessionToken,
} from "../auth";

export const authRouter = Router();

function getClientHash(req: Request): string {
  const clientIp = req.ip || req.socket.remoteAddress || "unknown";
  return createHmac("sha256", env.sessionSecret).update(clientIp).digest("hex");
}

async function limitLoginAttempts(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const { data, error } = await supabase.rpc("consume_admin_login_attempt", {
    p_client_hash: getClientHash(req),
  });

  if (error) {
    console.error("Admin login rate-limit check failed:", error.message);
    res.status(503).json({ error: "Login is temporarily unavailable." });
    return;
  }

  const attempt = Array.isArray(data) ? data[0] : null;
  if (
    !attempt ||
    typeof attempt.allowed !== "boolean" ||
    typeof attempt.retry_after_seconds !== "number"
  ) {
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
    p_client_hash: getClientHash(req),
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
  const token = req.cookies.hof_admin_session as string | undefined;
  res.json({ authenticated: verifySessionToken(token) });
});
