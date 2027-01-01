import { useEffect, useRef, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { useT } from "@/hooks/use-language";
import {
  getMarketingConsent,
  getOpenMarketingConsentEvent,
  hasMetaMarketingConsent,
  loadMetaPixel,
  revokeMetaPixelConsent,
  setMarketingConsent,
  trackMetaEvent,
} from "@/lib/meta-pixel";

export function MetaPixelConsent() {
  const t = useT();
  const [choice, setChoice] = useState<"accepted" | "declined" | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const savedChoice = getMarketingConsent();
    setChoice(savedChoice);
    if (savedChoice === "accepted") {
      loadMetaPixel();
    } else if (savedChoice === null) {
      setOpen(true);
    }

    const openPreferences = () => setOpen(true);
    const eventName = getOpenMarketingConsentEvent();
    window.addEventListener(eventName, openPreferences);
    return () => window.removeEventListener(eventName, openPreferences);
  }, []);

  function saveChoice(nextChoice: "accepted" | "declined") {
    setMarketingConsent(nextChoice);
    setChoice(nextChoice);
    setOpen(false);

    if (nextChoice === "accepted") {
      loadMetaPixel(true);
    } else {
      revokeMetaPixelConsent();
    }
  }

  return (
    <>
      {choice === "declined" && !open && (
        <button
          aria-label={t("privacy.settings")}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)_+_5.5rem)] left-3 z-40 border border-foreground/15 bg-background/95 px-3 py-2 text-[10px] font-medium uppercase tracking-wide text-foreground shadow-lg backdrop-blur-md hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember lg:bottom-6 lg:left-6"
          onClick={() => setOpen(true)}
          type="button"
        >
          {t("privacy.settings")}
        </button>
      )}
      {open && (
        <section
          aria-label={t("privacy.title")}
          className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-2xl border border-foreground/15 bg-background p-4 text-foreground shadow-2xl sm:inset-x-5 sm:bottom-5 sm:p-5"
          role="region"
        >
          <h2 className="text-sm font-semibold">{t("privacy.title")}</h2>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {t("privacy.description")}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              className="min-h-10 bg-foreground px-4 text-xs font-medium uppercase tracking-wide text-background"
              onClick={() => saveChoice("accepted")}
              type="button"
            >
              {t("privacy.accept")}
            </button>
            <button
              className="min-h-10 border border-foreground/25 px-4 text-xs font-medium uppercase tracking-wide"
              onClick={() => saveChoice("declined")}
              type="button"
            >
              {t("privacy.decline")}
            </button>
            {choice !== null && (
              <button
                className="min-h-10 px-3 text-xs underline underline-offset-4"
                onClick={() => setOpen(false)}
                type="button"
              >
                {t("privacy.close")}
              </button>
            )}
          </div>
        </section>
      )}
    </>
  );
}

export function MetaPixelPageTracking() {
  const locationKey = useLocation({
    select: (location) => `${location.pathname}${location.searchStr}`,
  });
  const previousLocation = useRef(locationKey);

  useEffect(() => {
    if (previousLocation.current === locationKey) return;
    previousLocation.current = locationKey;
    trackMetaEvent("PageView");
  }, [locationKey]);

  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;

      const url = new URL(anchor.href, window.location.href);
      let channel: string | null = null;
      if (url.protocol === "mailto:") channel = "email";
      else if (url.protocol === "tel:") channel = "phone";
      else if (
        url.hostname === "wa.me" ||
        url.hostname === "whatsapp.com" ||
        url.hostname.endsWith(".whatsapp.com")
      ) {
        channel = "whatsapp";
      } else if (url.hostname === "instagram.com" || url.hostname.endsWith(".instagram.com")) {
        channel = "instagram";
      } else if (url.origin === window.location.origin && url.pathname === "/contact") {
        channel = "contact_page";
      }

      if (channel) trackMetaEvent("Contact", { content_name: channel });
    };

    document.addEventListener("click", onDocumentClick, true);
    return () => document.removeEventListener("click", onDocumentClick, true);
  }, []);

  return null;
}
