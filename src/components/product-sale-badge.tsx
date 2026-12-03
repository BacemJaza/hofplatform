import { useT } from "@/hooks/use-language";

export function ProductSaleBadge({ discountPercent }: { discountPercent: number }) {
  const t = useT();

  if (discountPercent <= 0) return null;

  return (
    <span
      aria-label={t("campaign.discountLabel").replace("{percent}", String(discountPercent))}
      className="inline-flex items-center gap-1.5 border border-ember/45 bg-background/90 px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.18em] text-ember shadow-sm backdrop-blur-sm"
    >
      <span className="h-1 w-1 rounded-full bg-ember" aria-hidden="true" />
      {discountPercent}% {t("campaign.off")}
    </span>
  );
}
