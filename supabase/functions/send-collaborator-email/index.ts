import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const FROM_EMAIL = "houseofflagstn@gmail.com";
const BG = "#0c0b0a";
const FG = "#ece7df";
const MUTED = "#7d7669";
const HAIRLINE = "#2a2724";
const EMBER = "#d96a3a";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type EmailPayload = {
  email: string;
  customerName: string;
  subject: string;
  heading: string;
  body: string;
  products: Array<{
    name: string;
    imageUrl: string | null;
  }>;
  promoCodes: Array<{ code: string; description: string }>;
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function requiredSecret(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing secret: ${name}`);
  return value;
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
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
  </head>
  <body style="margin:0;padding:0;background:${BG};font-family:Georgia,'Times New Roman',serif;color:${FG};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;border:1px solid ${HAIRLINE};">
            <tr>
              <td style="padding:32px 32px 24px 32px;border-bottom:1px solid ${HAIRLINE};">
                <div style="font-size:10px;letter-spacing:0.5em;text-transform:uppercase;color:${EMBER};font-family:Helvetica,Arial,sans-serif;">HOUSE OF FLAGS</div>
              </td>
            </tr>
            ${inner}
            <tr>
              <td style="padding:24px 32px;border-top:1px solid ${HAIRLINE};font-size:10px;letter-spacing:0.4em;text-transform:uppercase;color:${MUTED};font-family:Helvetica,Arial,sans-serif;">
                We appreciate your trust.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildHtmlBody(
  customerName: string,
  heading: string,
  body: string,
  products: EmailPayload["products"],
  promoCodes: EmailPayload["promoCodes"],
): string {
  const paragraphs = body
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:${FG};">${paragraph
          .split("\n")
          .map(escapeHtml)
          .join("<br/>")}</p>`,
    )
    .join("");
  const productRows = [];
  for (let index = 0; index < products.length; index += 2) {
    const rowProducts = products.slice(index, index + 2);
    const cells = rowProducts
      .map(
        (product) => `
          <td width="${products.length === 1 ? "100%" : "50%"}" valign="top" style="padding:0 6px 12px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${HAIRLINE};">
              <tr>
                <td style="padding:10px;">
                  ${
                    product.imageUrl
                      ? `<img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" width="220" style="display:block;width:100%;max-width:220px;height:auto;border:0;margin:0 0 10px;" />`
                      : ""
                  }
                  <span style="font-size:14px;line-height:1.5;color:${FG};">${escapeHtml(product.name)}</span>
                </td>
              </tr>
            </table>
          </td>`,
      )
      .join("");
    productRows.push(`<tr>${cells}</tr>`);
  }
  const productCards = products.length
    ? `
        <h2 style="margin:32px 0 16px;font-size:18px;font-weight:normal;color:${FG};">Selected pieces (${products.length})</h2>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;">
          ${productRows.join("")}
        </table>`
    : "";
  const promoCodeCards = promoCodes.length
    ? `
        <h2 style="margin:32px 0 16px;font-size:18px;font-weight:normal;color:${FG};">Your promo codes</h2>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${promoCodes
            .map(
              (promoCode) => `
                <tr>
                  <td style="padding:14px 16px;border:1px solid ${HAIRLINE};">
                    <div style="font-family:Helvetica,Arial,sans-serif;font-size:16px;letter-spacing:0.15em;color:${EMBER};">${escapeHtml(promoCode.code)}</div>
                    <div style="margin-top:6px;font-size:12px;color:${MUTED};">${escapeHtml(promoCode.description)}</div>
                  </td>
                </tr>`,
            )
            .join("")}
        </table>`
    : "";

  return shell(`
    <tr>
      <td style="padding:32px;">
        <h1 style="margin:0 0 24px;font-size:34px;line-height:1.05;font-weight:normal;color:${FG};">${escapeHtml(heading)}</h1>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.65;color:${FG};">Hello ${escapeHtml(customerName)},</p>
        ${paragraphs}
        ${productCards}
        ${promoCodeCards}
      </td>
    </tr>`);
}

function encodeSubjectHeader(subject: string): string {
  const encoder = new TextEncoder();
  const words: string[] = [];
  let chunk = "";

  for (const character of subject) {
    if (encoder.encode(chunk + character).length > 42) {
      words.push(chunk);
      chunk = "";
    }
    chunk += character;
  }
  if (chunk) words.push(chunk);

  return words
    .map((word) => {
      const bytes = encoder.encode(word);
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return `=?UTF-8?B?${btoa(binary)}?=`;
    })
    .join("\r\n ");
}

function encodeRawEmail(payload: EmailPayload): string {
  const boundary = `alt_${crypto.randomUUID().replace(/-/g, "")}`;
  const textProducts = payload.products.flatMap((product) => [product.name, ""]);
  const textPromoCodes = payload.promoCodes.flatMap((promoCode) => [
    promoCode.code,
    promoCode.description,
    "",
  ]);
  const plainBody = [
    payload.heading,
    "",
    `Hello ${payload.customerName},`,
    "",
    payload.body,
    "",
    ...(textProducts.length ? ["Selected pieces:", "", ...textProducts] : []),
    ...(textPromoCodes.length ? ["Promo codes:", "", ...textPromoCodes] : []),
    "We appreciate your trust.",
  ].join("\r\n");
  const htmlBody = buildHtmlBody(
    payload.customerName,
    payload.heading,
    payload.body,
    payload.products,
    payload.promoCodes,
  );

  const message = [
    `From: House of Flags <${FROM_EMAIL}>`,
    `To: ${payload.email}`,
    `Subject: ${encodeSubjectHeader(payload.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    plainBody,
    "",
    `--${boundary}`,
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    htmlBody,
    "",
    `--${boundary}--`,
  ].join("\r\n");

  const bytes = new TextEncoder().encode(message);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function getGoogleAccessToken(): Promise<string> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: requiredSecret("GOOGLE_CLIENT_ID"),
      client_secret: requiredSecret("GOOGLE_CLIENT_SECRET"),
      refresh_token: requiredSecret("GOOGLE_REFRESH_TOKEN"),
      grant_type: "refresh_token",
    }),
  });
  const data = await response.json();
  if (!response.ok || typeof data.access_token !== "string") {
    throw new Error(`Google token exchange failed [${response.status}].`);
  }
  return data.access_token;
}

function parsePayload(value: unknown): EmailPayload | null {
  if (!value || typeof value !== "object") return null;
  const payload = value as Record<string, unknown>;
  const { email, customerName, subject, heading, body, products = [], promoCodes = [] } = payload;
  const normalizedEmail = typeof email === "string" ? email.trim() : "";
  if (
    normalizedEmail.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    typeof customerName !== "string" ||
    !customerName.trim() ||
    customerName.length > 160 ||
    typeof subject !== "string" ||
    !subject.trim() ||
    subject.length > 140 ||
    /[\r\n]/.test(subject) ||
    typeof heading !== "string" ||
    !heading.trim() ||
    heading.length > 160 ||
    typeof body !== "string" ||
    !body.trim() ||
    body.length > 10000 ||
    !Array.isArray(products) ||
    products.length > 12 ||
    !Array.isArray(promoCodes) ||
    promoCodes.length > 12 ||
    products.some((product) => {
      if (!product || typeof product !== "object") return true;
      const item = product as Record<string, unknown>;
      return (
        typeof item.name !== "string" ||
        !item.name.trim() ||
        item.name.length > 120 ||
        (item.imageUrl !== null &&
          (typeof item.imageUrl !== "string" ||
            item.imageUrl.length > 2000 ||
            !item.imageUrl.startsWith("https://")))
      );
    }) ||
    promoCodes.some((promoCode) => {
      if (!promoCode || typeof promoCode !== "object") return true;
      const item = promoCode as Record<string, unknown>;
      return (
        typeof item.code !== "string" ||
        !item.code.trim() ||
        item.code.length > 40 ||
        typeof item.description !== "string" ||
        !item.description.trim() ||
        item.description.length > 180
      );
    })
  ) {
    return null;
  }
  return {
    email: normalizedEmail,
    customerName: customerName.trim(),
    subject: subject.trim(),
    heading: heading.trim(),
    body: body.trim(),
    products: products as EmailPayload["products"],
    promoCodes: promoCodes as EmailPayload["promoCodes"],
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  try {
    const payload = parsePayload(await req.json());
    if (!payload) return jsonResponse({ error: "Invalid email fields." }, 400);

    const accessToken = await getGoogleAccessToken();
    const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: encodeRawEmail(payload) }),
    });
    if (!response.ok) {
      console.error(
        "Gmail collaborator email send failed:",
        response.status,
        await response.text(),
      );
      return jsonResponse({ error: "Gmail rejected the message." }, 502);
    }

    return jsonResponse({ ok: true });
  } catch (error) {
    console.error("send-collaborator-email failed:", error);
    return jsonResponse({ error: "Email service is unavailable." }, 500);
  }
});
