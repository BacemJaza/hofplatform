import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const FROM_EMAIL = "houseofflagstn@gmail.com";
const OWNER_EMAIL = Deno.env.get("OWNER_NOTIFICATION_EMAIL") || FROM_EMAIL;
const BG = "#0c0b0a";
const FG = "#ece7df";
const MUTED = "#7d7669";
const HAIRLINE = "#2a2724";
const EMBER = "#d96a3a";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-contact-email-secret",
};

type ContactPayload = {
  full_name: string;
  email: string;
  notes: string;
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function timingSafeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  const leftBytes = encoder.encode(left);
  const rightBytes = encoder.encode(right);
  let difference = leftBytes.length ^ rightBytes.length;
  const length = Math.max(leftBytes.length, rightBytes.length);

  for (let index = 0; index < length; index += 1) {
    difference |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }

  return difference === 0;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shell(inner: string): string {
  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
  <body style="margin:0;padding:0;background:${BG};font-family:Georgia,'Times New Roman',serif;color:${FG};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:40px 16px;">
      <tr><td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;border:1px solid ${HAIRLINE};">
          <tr><td style="padding:32px 32px 24px;border-bottom:1px solid ${HAIRLINE};">
            <div style="font-size:10px;letter-spacing:0.5em;text-transform:uppercase;color:${EMBER};font-family:Helvetica,Arial,sans-serif;">HOUSE OF FLAGS</div>
          </td></tr>
          ${inner}
          <tr><td style="padding:24px 32px;border-top:1px solid ${HAIRLINE};font-size:10px;letter-spacing:0.4em;text-transform:uppercase;color:${MUTED};font-family:Helvetica,Arial,sans-serif;">We appreciate your trust.</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

function messageParagraphs(notes: string): string {
  return notes
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:${FG};">${paragraph
          .split("\n")
          .map(escapeHtml)
          .join("<br/>")}</p>`,
    )
    .join("");
}

function buildOwnerEmail(payload: ContactPayload): { plain: string; html: string } {
  return {
    plain: [
      "HOUSE OF FLAGS",
      "New contact message",
      "",
      `Name: ${payload.full_name}`,
      `Email: ${payload.email}`,
      "",
      "Message:",
      payload.notes,
    ].join("\r\n"),
    html: shell(`
      <tr><td style="padding:32px;">
        <div style="font-size:10px;letter-spacing:0.5em;text-transform:uppercase;color:${EMBER};font-family:Helvetica,Arial,sans-serif;margin-bottom:16px;">Website contact form</div>
        <h1 style="margin:0 0 24px;font-size:34px;line-height:1.05;font-weight:normal;color:${FG};">New contact message</h1>
        <p style="margin:0 0 8px;font-size:14px;line-height:1.65;color:${FG};"><strong>Name:</strong> ${escapeHtml(payload.full_name)}</p>
        <p style="margin:0 0 24px;font-size:14px;line-height:1.65;color:${FG};"><strong>Email:</strong> <a href="mailto:${escapeHtml(payload.email)}" style="color:${EMBER};">${escapeHtml(payload.email)}</a></p>
        <div style="border-top:1px solid ${HAIRLINE};padding-top:20px;">${messageParagraphs(payload.notes)}</div>
      </td></tr>`),
  };
}

function encodeSubjectHeader(subject: string): string {
  const bytes = new TextEncoder().encode(subject);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function encodeRawEmail(
  to: string,
  subject: string,
  plain: string,
  html: string,
  replyTo?: string,
): string {
  const boundary = `alt_${crypto.randomUUID().replace(/-/g, "")}`;
  const message = [
    `From: House of Flags <${FROM_EMAIL}>`,
    `To: ${to}`,
    ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
    `Subject: ${encodeSubjectHeader(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    plain,
    "",
    `--${boundary}`,
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    html,
    "",
    `--${boundary}--`,
  ].join("\r\n");
  const bytes = new TextEncoder().encode(message);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function parsePayload(value: unknown): ContactPayload | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const fullName = typeof input.full_name === "string" ? input.full_name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim() : "";
  const notes = typeof input.notes === "string" ? input.notes.trim() : "";
  if (
    !fullName ||
    fullName.length > 120 ||
    !email ||
    email.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !notes ||
    notes.length > 2000
  ) {
    return null;
  }
  return { full_name: fullName, email, notes };
}

async function getGoogleAccessToken(): Promise<string> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN");
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Missing Google email secrets");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await response.json();
  if (!response.ok || typeof data.access_token !== "string") {
    throw new Error(`Google token exchange failed [${response.status}].`);
  }
  return data.access_token;
}

async function sendEmail(
  accessToken: string,
  to: string,
  subject: string,
  body: { plain: string; html: string },
  replyTo?: string,
): Promise<void> {
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      raw: encodeRawEmail(to, subject, body.plain, body.html, replyTo),
    }),
  });
  if (!response.ok) {
    console.error("Contact email delivery failed:", response.status, await response.text());
    throw new Error(`Gmail rejected contact email [${response.status}].`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const expectedSecret = Deno.env.get("CHECKOUT_EMAIL_SECRET");
  if (!expectedSecret) {
    console.error("CHECKOUT_EMAIL_SECRET is not configured");
    return jsonResponse({ error: "Contact email service is unavailable." }, 503);
  }
  const providedSecret = req.headers.get("x-contact-email-secret") ?? "";
  if (!timingSafeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  try {
    const payload = parsePayload(await req.json());
    if (!payload) return jsonResponse({ error: "Invalid contact fields." }, 400);

    const accessToken = await getGoogleAccessToken();
    try {
      await sendEmail(
        accessToken,
        OWNER_EMAIL,
        "HOUSE OF FLAGS — New contact message",
        buildOwnerEmail(payload),
        payload.email,
      );
      return jsonResponse({ ownerEmailSent: true });
    } catch (error) {
      console.error("Contact owner notification was not delivered:", error);
      return jsonResponse({ ownerEmailSent: false });
    }
  } catch (error) {
    console.error("send-contact-form-email failed:", error);
    return jsonResponse({ error: "Contact email service is unavailable." }, 500);
  }
});
