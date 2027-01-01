import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Mail, Phone } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { useT } from "@/hooks/use-language";
import { openMarketingConsent } from "@/lib/meta-pixel";

const TIKTOK_URL = "https://www.tiktok.com/@houseofflagstn";
const INSTAGRAM_URL = "https://www.instagram.com/houseofflagstn";
const EMAIL = "houseofflagstn@gmail.com";
const PHONE_DISPLAY = "+216 53 069 199";
const PHONE_HREF = "+21653069199";

export function SiteFooter() {
  const t = useT();
  return (
    <footer className="mt-20 border-t hairline md:mt-32">
      <div className="mx-auto max-w-[1600px] px-5 pt-10 pb-28 sm:px-6 sm:pt-12 md:px-10 md:py-16">
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 md:gap-12">
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-3">
              <BrandLogo className="h-10 w-auto shrink-0 md:h-12" />
              <p className="font-display text-xl tracking-tight md:text-2xl">HOUSE OF FLAGS</p>
            </div>
            <p className="mt-3 max-w-xs text-xs text-muted-foreground md:mt-4 md:text-sm">
              {t("footer.tag")}
            </p>
          </div>
          <div className="col-span-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground md:col-span-1 md:text-xs md:tracking-[0.25em]">
            <p className="text-foreground">{t("footer.follow")}</p>
            <ul className="mt-3 grid grid-cols-2 gap-3 md:mt-4 md:block md:space-y-3">
              <li>
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-between border-b hairline text-[11px] tracking-[0.14em] transition-colors hover:text-foreground md:min-h-0 md:justify-start md:border-0 md:text-xs md:tracking-[0.25em]"
                >
                  Instagram
                  <ArrowUpRight aria-hidden="true" className="size-3.5 md:hidden" />
                </a>
              </li>
              <li>
                <a
                  href={TIKTOK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-between border-b hairline text-[11px] tracking-[0.14em] transition-colors hover:text-foreground md:min-h-0 md:justify-start md:border-0 md:text-xs md:tracking-[0.25em]"
                >
                  TikTok
                  <ArrowUpRight aria-hidden="true" className="size-3.5 md:hidden" />
                </a>
              </li>
            </ul>
          </div>
          <div className="col-span-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground md:col-span-1 md:text-xs md:tracking-[0.25em]">
            <p className="text-foreground">{t("footer.contact")}</p>
            <ul className="mt-3 space-y-2 md:mt-4 md:space-y-3">
              <li>
                <a
                  href={`mailto:${EMAIL}`}
                  className="flex min-h-11 items-center gap-3 border-b hairline text-xs normal-case tracking-normal text-foreground transition-colors hover:text-[hsl(var(--ember,15_70%_55%))] md:min-h-0 md:border-0 md:text-sm"
                >
                  <Mail aria-hidden="true" className="size-4 shrink-0 text-ember md:hidden" />
                  {EMAIL}
                </a>
              </li>
              <li>
                <a
                  href={`tel:${PHONE_HREF}`}
                  className="flex min-h-11 items-center gap-3 border-b hairline text-xs normal-case tracking-normal text-foreground transition-colors hover:text-[hsl(var(--ember,15_70%_55%))] md:min-h-0 md:border-0 md:text-sm"
                >
                  <Phone aria-hidden="true" className="size-4 shrink-0 text-ember md:hidden" />
                  {PHONE_DISPLAY}
                </a>
              </li>
              <li className="pt-1 text-[11px] normal-case leading-relaxed tracking-normal text-muted-foreground md:pt-0">
                {t("footer.contactNote")}
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t hairline pt-5 text-[9px] uppercase tracking-[0.18em] text-muted-foreground md:mt-16 md:flex-row md:items-center md:gap-4 md:pt-8 md:text-[10px] md:tracking-[0.3em]">
          <div className="flex flex-col gap-2 md:flex-row md:gap-4">
            <p>{t("footer.rights")}</p>
            <button
              type="button"
              onClick={openMarketingConsent}
              className="text-left underline underline-offset-4 hover:text-foreground"
            >
              {t("privacy.settings")}
            </button>
          </div>
          <p>{t("footer.made")}</p>
        </div>
      </div>
    </footer>
  );
}