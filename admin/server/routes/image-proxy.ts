import { Router } from "express";
import { requireAuth } from "../auth";
import { env } from "../env";

export const imageProxyRouter = Router();
imageProxyRouter.use(requireAuth);

function isAllowedExternalImage(url: URL): boolean {
  if (url.username || url.password) return false;
  if (url.hostname === "i.postimg.cc") {
    return url.protocol === "https:" && !url.port;
  }

  const supabaseOrigin = new URL(env.supabaseUrl).origin;
  return (
    url.origin === supabaseOrigin &&
    url.pathname.startsWith("/storage/v1/object/public/") &&
    (!env.isProduction || url.protocol === "https:")
  );
}

function resolveImageUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    if (trimmed.startsWith("/")) {
      const base = new URL(env.storefrontUrl);
      const parsed = new URL(trimmed, base);
      if (parsed.origin !== base.origin) return null;
      if (env.isProduction && parsed.protocol !== "https:") return null;
      return parsed.toString();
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
      signal: AbortSignal.timeout(30_000),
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
