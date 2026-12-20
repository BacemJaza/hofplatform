import { BrandLogo } from "@/components/brand-logo";
import { useT } from "@/hooks/use-language";

export function ProductsLoading() {
  const t = useT();
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={t("common.loadingProducts")}
      className="hero-backdrop fixed inset-0 z-[70] flex min-h-svh items-center justify-center overflow-hidden px-6"
    >
      <div className="w-full max-w-3xl text-center">
        <BrandLogo className="mx-auto h-20 w-auto sm:h-24" />
        <p className="mt-5 font-display text-xl tracking-[0.14em] sm:text-2xl">HOUSE OF FLAGS</p>
        <p className="mt-4 inline-flex items-center gap-3 text-[10px] font-medium uppercase tracking-[0.3em] text-muted-foreground">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-ember" />
          {t("hero.tag")}
        </p>

        <div className="mx-auto mt-10 w-full max-w-52">
          <div className="h-px overflow-hidden bg-foreground/15">
            <div className="loading-sweep h-full bg-ember" />
          </div>
          <p className="mt-4 text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
            {t("common.loadingProducts")}
          </p>
        </div>
      </div>
    </div>
  );
}