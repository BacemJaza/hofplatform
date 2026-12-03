import { Link } from "@tanstack/react-router";
import { useLanguage, useT } from "@/hooks/use-language";

export function PublicCampaignBanner({
  discountPercent,
  expiresAt,
  promoName,
}: {
  discountPercent: number;
  expiresAt: string | null;
  promoName: string;
}) {
  const t = useT();
  const { lang } = useLanguage();
  const expiryTime = expiresAt ? new Date(expiresAt).getTime() : Number.NaN;
  const expiryDate = Number.isFinite(expiryTime)
    ? new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(expiryTime)
    : null;
  const shortExpiryDate = Number.isFinite(expiryTime)
    ? new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }).format(expiryTime)
    : null;
  const offerText = t("campaign.topBarText").replace("{percent}", String(discountPercent));
  const desktopOfferText = expiryDate
    ? `${offerText} ${t("campaign.topBarUntil").replace("{date}", expiryDate)}`
    : offerText;
  const mobileOfferText = shortExpiryDate
    ? t("campaign.topBarShort")
        .replace("{percent}", String(discountPercent))
        .replace("{date}", shortExpiryDate)
    : offerText;

  return (
    <aside
      aria-label={t("campaign.ariaLabel")}
      className="sticky top-0 z-[60] border-b border-ember/20 bg-secondary/95 text-foreground shadow-sm backdrop-blur-md"
    >
      <div className="mx-auto grid h-9 max-w-[1600px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 sm:px-6 md:px-10">
        <p className="min-w-0 truncate font-sans text-[9px] font-medium tracking-normal sm:text-xs">
          <span
            className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-ember"
            aria-hidden="true"
          />
          <span className="hidden sm:inline">{desktopOfferText}</span>
          <span className="sm:hidden">{mobileOfferText}</span>
        </p>
        <span className="inline-flex max-w-[28vw] items-center justify-self-center gap-1.5 truncate border border-ember/35 bg-background/60 px-2 py-0.5 font-sans text-[8px] font-semibold uppercase tracking-[0.14em] text-ember sm:gap-2 sm:px-2.5 sm:text-[10px] sm:tracking-[0.22em]">
          <span className="h-1 w-1 shrink-0 bg-ember" aria-hidden="true" />
          {promoName}
        </span>
        <Link
          to="/drops"
          aria-label={t("campaign.topBarAction")}
          className="justify-self-end whitespace-nowrap font-sans text-[10px] font-semibold tracking-normal transition-colors hover:ember-text sm:text-xs"
        >
          <span className="hidden sm:inline">{t("campaign.topBarAction")}</span>
          <span className="sm:ml-1.5" aria-hidden="true">
            →
          </span>
        </Link>
      </div>
    </aside>
  );
}
