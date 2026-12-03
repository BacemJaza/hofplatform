import { createHmac } from "node:crypto";
import { getRequestIP, setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getServerSupabaseServiceRoleKey } from "@/integrations/supabase/server-env";

type PublicSubmissionScope = "contact" | "order" | "pre_order" | "promo";

export async function enforcePublicSubmissionRateLimit(
  scope: PublicSubmissionScope,
): Promise<boolean> {
  const clientIp = getRequestIP({ xForwardedFor: true });
  const hmacKey = getServerSupabaseServiceRoleKey();

  if (!clientIp || !hmacKey) {
    console.error("Public submission rate limiting is not configured for this request.");
    throw new Error("Public submission rate limiting is unavailable.");
  }

  const clientHash = createHmac("sha256", hmacKey).update(`${scope}:${clientIp}`).digest("hex");
  const { data, error } = await supabaseAdmin.rpc("consume_public_submission_attempt", {
    p_client_hash: clientHash,
    p_scope: scope,
  });

  if (error) {
    console.error("Public submission rate-limit check failed:", error.message);
    throw new Error("Public submission rate limiting is unavailable.");
  }

  const attempt = Array.isArray(data) ? data[0] : null;
  if (
    !attempt ||
    typeof attempt.allowed !== "boolean" ||
    typeof attempt.retry_after_seconds !== "number"
  ) {
    console.error("Public submission rate-limit check returned an invalid response.");
    throw new Error("Public submission rate limiting is unavailable.");
  }

  if (!attempt.allowed) {
    setResponseStatus(429);
    setResponseHeader("Retry-After", String(Math.max(1, attempt.retry_after_seconds)));
    return false;
  }

  return true;
}
