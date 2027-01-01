import { META_PIXEL_ID } from "@/lib/meta-pixel-config";

const CONSENT_KEY = "house-of-flags-marketing-consent";
const OPEN_EVENT = "house-of-flags:open-marketing-consent";

export type MarketingConsent = "accepted" | "declined" | null;
export type MetaEventName =
  "PageView" | "ViewContent" | "Contact" | "Lead" | "AddToCart" | "InitiateCheckout" | "Purchase";

export type MetaEventParameters = Record<
  string,
  string | number | boolean | string[] | Array<{ id: string; quantity: number }> | null
>;

type MetaPixelFunction = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  loaded?: boolean;
  version?: string;
};

type PixelWindow = Window & {
  fbq?: MetaPixelFunction;
  _fbq?: unknown;
};

type PendingEvent = {
  eventName: MetaEventName;
  parameters?: MetaEventParameters;
  eventId?: string | null;
};

let memoryConsent: MarketingConsent = null;
const pendingEvents: PendingEvent[] = [];

function getPixel() {
  if (typeof window === "undefined") return undefined;
  return (window as PixelWindow).fbq;
}

export function getMarketingConsent(): MarketingConsent {
  if (typeof window === "undefined") return null;

  try {
    const storedChoice = window.localStorage.getItem(CONSENT_KEY);
    if (storedChoice === "accepted" || storedChoice === "declined") {
      memoryConsent = storedChoice;
      return storedChoice;
    }
  } catch {
    return memoryConsent;
  }

  return memoryConsent;
}

export function setMarketingConsent(choice: Exclude<MarketingConsent, null>) {
  memoryConsent = choice;
  try {
    window.localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    // Keep the choice for this page session when browser storage is unavailable.
  }
}

export function hasMetaMarketingConsent() {
  return getMarketingConsent() === "accepted";
}

export function createMetaEventId() {
  if (typeof window === "undefined" || !window.crypto?.randomUUID) return null;
  return window.crypto.randomUUID();
}

function dispatchEvent(event: PendingEvent) {
  const fbq = getPixel();
  if (!fbq) {
    pendingEvents.push(event);
    return;
  }

  if (event.eventId) {
    fbq("track", event.eventName, event.parameters ?? {}, { eventID: event.eventId });
  } else if (event.parameters) {
    fbq("track", event.eventName, event.parameters);
  } else {
    fbq("track", event.eventName);
  }
}

function flushPendingEvents() {
  const queuedEvents = pendingEvents.splice(0, pendingEvents.length);
  for (const event of queuedEvents) dispatchEvent(event);
}

export function trackMetaEvent(
  eventName: MetaEventName,
  parameters?: MetaEventParameters,
  eventId?: string | null,
) {
  if (!hasMetaMarketingConsent()) return;

  try {
    dispatchEvent({ eventName, parameters, eventId });
  } catch (error) {
    console.warn(`Meta Pixel event could not be queued: ${eventName}`, error);
  }
}

export function loadMetaPixel(sendPageViewIfAlreadyLoaded = false) {
  if (typeof window === "undefined") return;

  const pixelWindow = window as PixelWindow;
  if (pixelWindow.fbq?.loaded) {
    pixelWindow.fbq("consent", "grant");
    if (sendPageViewIfAlreadyLoaded) pixelWindow.fbq("track", "PageView");
    flushPendingEvents();
    return;
  }

  if (pixelWindow.fbq) {
    pixelWindow.fbq("consent", "grant");
    if (sendPageViewIfAlreadyLoaded) pixelWindow.fbq("track", "PageView");
    flushPendingEvents();
    return;
  }

  const fbq: MetaPixelFunction = (...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue?.push(args);
  };
  fbq.queue = [];
  fbq.loaded = true;
  fbq.version = "2.0";
  pixelWindow.fbq = fbq;
  pixelWindow._fbq = fbq;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  script.addEventListener("error", () => {
    console.error("Meta Pixel script failed to load.");
  });
  document.head.appendChild(script);

  fbq("init", META_PIXEL_ID);
  fbq("consent", "grant");
  fbq("track", "PageView");
  flushPendingEvents();
}

export function revokeMetaPixelConsent() {
  pendingEvents.length = 0;
  getPixel()?.("consent", "revoke");
  document.cookie = "_fbp=; Max-Age=0; path=/; SameSite=Lax";
  document.cookie = "_fbc=; Max-Age=0; path=/; SameSite=Lax";
}

export function openMarketingConsent() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_EVENT));
}

export function getOpenMarketingConsentEvent() {
  return OPEN_EVENT;
}
