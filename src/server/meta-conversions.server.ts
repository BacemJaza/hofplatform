import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { META_PIXEL_ID } from "@/lib/meta-pixel-config";

const META_GRAPH_VERSION = "v27.0";
let warnedAboutMissingToken = false;

type MetaConversionEvent = "Lead" | "Purchase";
type MetaCustomData = {
  content_name?: string;
  content_ids?: string[];
  content_type?: string;
  contents?: Array<{ id: string; quantity: number }>;
  num_items?: number;
  currency?: string;
  value?: number;
};

function getEventSourceUrl() {
  const referer = getRequestHeader("referer");
  if (!referer) return null;

  try {
    const url = new URL(referer);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function getCookieValue(cookieHeader: string | undefined, name: string) {
  if (!cookieHeader) return undefined;
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${escapedName}=([^;]*)`));
  if (!match?.[1]) return undefined;
  const value = match[1].trim();
  return value.length <= 300 ? value : undefined;
}

async function sendMetaEvent(
  eventName: MetaConversionEvent,
  eventId: string,
  customData: MetaCustomData,
) {
  const accessToken = process.env.META_PIXEL_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    if (!warnedAboutMissingToken) {
      console.warn("Meta CAPI is not configured: META_PIXEL_ACCESS_TOKEN is missing.");
      warnedAboutMissingToken = true;
    }
    return;
  }

  const eventSourceUrl = getEventSourceUrl();
  const clientUserAgent = getRequestHeader("user-agent")?.slice(0, 1000);
  if (!eventSourceUrl || !clientUserAgent) {
    console.warn(
      `Meta CAPI ${eventName} event skipped: request attribution headers are unavailable.`,
    );
    return;
  }

  const userData: Record<string, string> = { client_user_agent: clientUserAgent };
  try {
    const clientIp = getRequestIP({ xForwardedFor: true });
    if (clientIp) userData.client_ip_address = clientIp;
  } catch {
    // IP matching is optional; the event still includes the browser user agent.
  }

  const cookieHeader = getRequestHeader("cookie");
  const fbp = getCookieValue(cookieHeader, "_fbp");
  const fbc = getCookieValue(cookieHeader, "_fbc");
  if (fbp) userData.fbp = fbp;
  if (fbc) userData.fbc = fbc;

  const endpoint = new URL(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${META_PIXEL_ID}/events`,
  );
  endpoint.searchParams.set("access_token", accessToken);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  const testEventCode = process.env.META_CAPI_TEST_EVENT_CODE?.trim();

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        data: [
          {
            event_name: eventName,
            event_time: Math.floor(Date.now() / 1000),
            event_id: eventId,
            action_source: "website",
            event_source_url: eventSourceUrl,
            user_data: userData,
            custom_data: customData,
          },
        ],
        ...(testEventCode ? { test_event_code: testEventCode } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.error(`Meta CAPI ${eventName} event rejected by Meta:`, response.status);
    }
  } finally {
    clearTimeout(timeout);
  }
}

export function sendMetaLeadEvent(eventId: string) {
  return sendMetaEvent("Lead", eventId, { content_name: "contact_form" });
}

export function sendMetaPurchaseEvent(
  eventId: string,
  total: number,
  items: Array<{ slug: string; qty: number }>,
) {
  return sendMetaEvent("Purchase", eventId, {
    content_ids: items.map((item) => item.slug),
    content_type: "product",
    contents: items.map((item) => ({ id: item.slug, quantity: item.qty })),
    num_items: items.reduce((count, item) => count + item.qty, 0),
    value: total,
    currency: "TND",
  });
}
