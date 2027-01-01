import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendFeedbackEmail } from "@/server/notifications.server";
import { enforcePublicSubmissionRateLimit } from "@/server/public-submission-rate-limit.server";
import { sendMetaLeadEvent } from "@/server/meta-conversions.server";

const feedbackSchema = z.object({
  full_name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(255),
  notes: z.string().trim().min(1).max(2000),
  metaEventId: z.string().uuid().optional(),
});

export const submitFeedback = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => feedbackSchema.parse(input))
  .handler(async ({ data }) => {
    if (!(await enforcePublicSubmissionRateLimit("contact"))) {
      return { ok: false as const, error: "Too many messages. Please try again later." };
    }

    try {
      const { error } = await supabaseAdmin.from("contact_messages").insert({
        full_name: data.full_name,
        email: data.email,
        notes: data.notes,
      });

      if (error) {
        console.error("submitFeedback insert failed:", error.message);
        const misconfigured =
          error.message.includes("not configured") || error.message.includes("Missing Supabase");
        return {
          ok: false as const,
          error: misconfigured
            ? "Contact form is temporarily unavailable. Try again later."
            : "Could not save your message.",
        };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("submitFeedback insert threw:", message);
      const misconfigured =
        message.includes("not configured") || message.includes("Missing Supabase");
      return {
        ok: false as const,
        error: misconfigured
          ? "Contact form is temporarily unavailable. Try again later."
          : "Could not save your message.",
      };
    }

    if (data.metaEventId) {
      await sendMetaLeadEvent(data.metaEventId).catch((error) => {
        console.error(
          "Meta CAPI Lead event failed:",
          error instanceof Error ? error.name : "Unknown error",
        );
      });
    }

    let ownerEmailSent = false;
    try {
      ({ ownerEmailSent } = await sendFeedbackEmail(data));
    } catch (mailErr) {
      const message = mailErr instanceof Error ? mailErr.message : "Unknown email error";
      console.error("submitFeedback email notification failed:", message);
    }

    return { ok: true as const, ownerEmailSent };
  });
