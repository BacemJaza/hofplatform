import { Instagram, Mail, Phone } from "lucide-react";
import { useT } from "@/hooks/use-language";

const EMAIL = "houseofflagstn@gmail.com";
const PHONE_DISPLAY = "+216 53 069 199";
const PHONE_HREF = "+21653069199";
const INSTAGRAM_URL = "https://www.instagram.com/houseofflagstn";

const linkClassName =
  "group flex size-11 items-center justify-center rounded-full text-ember transition-colors hover:bg-foreground hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember";

export function ContactDock() {
  const t = useT();

  return (
    <nav
      aria-label={t("nav.contact")}
      className="fixed bottom-[calc(env(safe-area-inset-bottom)_+_1rem)] left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border hairline bg-background/90 p-1.5 shadow-lg backdrop-blur-md lg:bottom-6 lg:left-auto lg:right-6 lg:top-auto lg:translate-x-0 lg:translate-y-0 lg:flex-col"
    >
      <a
        href={`mailto:${EMAIL}`}
        aria-label={`${t("contact.email")}: ${EMAIL}`}
        title={t("contact.email")}
        className={linkClassName}
      >
        <Mail aria-hidden="true" className="size-4" />
      </a>
      <a
        href={`tel:${PHONE_HREF}`}
        aria-label={`${t("contact.phone")}: ${PHONE_DISPLAY}`}
        title={t("contact.phone")}
        className={linkClassName}
      >
        <Phone aria-hidden="true" className="size-4" />
      </a>
      <a
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Instagram @houseofflagstn"
        title="Instagram"
        className={linkClassName}
      >
        <Instagram aria-hidden="true" className="size-4" />
      </a>
    </nav>
  );
}
