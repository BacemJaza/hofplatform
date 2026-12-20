import { createFileRoute, Link } from "@tanstack/react-router";
import heroFlag from "@/assets/hero-flag-1536.webp";
import heroPennant from "@/assets/hero-pennant.png";
import { ProductBuyCard } from "@/components/product-buy-card";
import { ProductCard } from "@/components/product-card";
import { ProductsLoading } from "@/components/products-loading";
import { useT } from "@/hooks/use-language";
import { prioritizeProductsByStock } from "@/lib/products";
import { getProducts } from "@/lib/products.server";
import { getActivePublicDiscount } from "@/lib/discounts.functions.server";

export const Route = createFileRoute("/")({
  loader: async () => {
    const [loadedProducts, publicDiscount] = await Promise.all([
      getProducts(),
      getActivePublicDiscount(),
    ]);
    const products = prioritizeProductsByStock(loadedProducts);
    const activeProducts = products.filter((product) => product.status === "active");
    const featured = activeProducts.length === 1 ? activeProducts[0] : null;

    return {
      products,
      featured,
      heroProduct: activeProducts[0] ?? products[0] ?? null,
      publicDiscount,
    };
  },
  head: () => ({
    meta: [
      { title: "HOUSE OF FLAGS — Collection 001 | Fabric Wall Art" },
      {
        name: "description",
        content:
          "Explore Collection 001 by HOUSE OF FLAGS: limited-release fabric wall art designed to bring character to your space.",
      },
      { property: "og:title", content: "HOUSE OF FLAGS — Collection 001" },
      {
        property: "og:description",
        content: "Discover distinctive fabric wall art from HOUSE OF FLAGS.",
      },
      { property: "og:image", content: heroFlag },
      { property: "twitter:image", content: heroFlag },
    ],
  }),
  pendingComponent: ProductsLoading,
  errorComponent: HomeError,
  component: Index,
});

function HomeError({ error }: { error: unknown }) {
  const t = useT();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 pt-24 text-center">
      <p className="font-display text-4xl">{t("home.loadErrorTitle")}</p>
      <p className="max-w-md text-base text-muted-foreground">{t("home.loadErrorBody")}</p>
      {import.meta.env.DEV && error instanceof Error && error.message && (
        <pre className="mt-2 max-h-40 max-w-lg overflow-auto rounded-md bg-muted p-3 text-left font-mono text-xs text-destructive">
          {error.message}
        </pre>
      )}
      <Link
        to="/"
        className="mt-2 text-xs uppercase tracking-[0.3em] underline-offset-8 hover:underline"
      >
        {t("common.retry")}
      </Link>
    </div>
  );
}

const HOME_DESIGN_LIMIT = 6;
const HOME_MOBILE_DESIGN_LIMIT = 3;

function Index() {
  const t = useT();
  const { products, featured, heroProduct, publicDiscount } = Route.useLoaderData();
  const homeProducts = products.slice(0, HOME_DESIGN_LIMIT);
  const homeFeatured =
    featured && homeProducts.some((product) => product.slug === featured.slug) ? featured : null;
  const gridProducts = homeProducts.filter((product) => product.slug !== homeFeatured?.slug);
  const mobileGridLimit = HOME_MOBILE_DESIGN_LIMIT - (homeFeatured ? 1 : 0);
  const marquee = [
    t("marquee.1"),
    "★",
    t("marquee.2"),
    "★",
    t("marquee.3"),
    "★",
    t("marquee.4"),
    "★",
    t("marquee.5"),
    "★",
  ];

  return (
    <>
      {/* MARQUEE */}
      <div className="relative mx-auto mt-25 overflow-hidden border-y hairline py-3 sm:py-6">
        <div className="flex w-max animate-marquee gap-10 whitespace-nowrap font-display text-[15px] tracking-[0.05em] text-muted-foreground/60 sm:gap-16 sm:text-xl">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="flex gap-10 sm:gap-16">
              {marquee.map((tx, j) => (
                <span key={j}>{tx}</span>
              ))}
            </div>
          ))}
        </div>
      </div>
      {/* HERO */}
      <section className="hero-backdrop flex min-h-[56svh] w-full sm:min-h-[64vh] md:min-h-[max(72vh,560px)] lg:min-h-[640px]">
        <div className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 items-center px-4 py-8 sm:px-6 sm:py-12 md:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)] md:gap-8 md:px-10 md:py-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)] lg:gap-12 lg:py-6">
          <div className="flex flex-col items-center justify-center gap-3 text-center sm:gap-5 md:items-start md:gap-8 md:text-left">
            <p
              className="animate-fade-in inline-flex max-w-[calc(100vw-2rem)] items-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-foreground sm:max-w-none sm:text-sm sm:tracking-[0.25em]"
              style={{ animationDelay: "200ms" }}
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-ember" />
              <span>{t("hero.tag")}</span>
            </p>
            <h1
              className="animate-fade-up max-w-[90vw] px-1 font-display text-[clamp(2.35rem,11vw,10rem)] leading-[0.9] wrap-break-word md:max-w-none md:text-[clamp(3.5rem,8vw,6rem)] md:leading-[0.9] lg:text-[clamp(5rem,7.5vw,9rem)] lg:leading-[0.85]"
              style={{ animationDelay: "400ms" }}
            >
              {"HOUSE OF FLAGS"}
            </h1>
            <div className="relative mx-auto my-1 flex aspect-[560/660] w-[min(74vw,300px)] items-center justify-center md:hidden">
              <div
                aria-hidden="true"
                className="absolute inset-[8%] rounded-full bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--ember)_15%,transparent)_0%,transparent_68%)]"
              />
              <div aria-hidden="true" className="absolute inset-x-[8%] top-[6%] bottom-[6%] border border-foreground/10" />
              <img
                src={heroPennant}
                alt="Black hanging pennant with the HOUSE OF FLAGS geometric emblem"
                fetchPriority="high"
                className="relative z-[1] h-full w-full object-contain drop-shadow-[0_18px_20px_rgb(0_0_0/0.18)]"
              />
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[2] h-full w-full text-ember/80"
                viewBox="0 0 560 660"
                preserveAspectRatio="none"
                fill="none"
              >
                <path d="M228 88 L270 48" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="270" cy="48" r="3" fill="currentColor" />
                <path d="M370 220 L421 183" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="421" cy="183" r="3" fill="currentColor" />
                <path d="M370 411 L397 410" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="397" cy="410" r="3" fill="currentColor" />
              </svg>
              <span className="absolute left-[1%] top-[12%] z-[3] w-[40%] border border-ember/35 bg-background/95 px-1.5 py-1.5 text-left shadow-sm">
                <span className="block text-[clamp(0.5rem,2vw,0.65rem)] font-semibold uppercase leading-none tracking-[0.08em] text-foreground">
                  {t("hero.calloutSupport")}
                </span>
                <span className="mt-1 block border-t border-foreground/10 pt-1 text-[clamp(0.5rem,1.45vw,0.625rem)] font-medium uppercase leading-none tracking-[0.08em] text-muted-foreground">
                  {t("hero.calloutSupportMethod")}
                </span>
              </span>
              <span className="absolute right-[2%] top-[32%] z-[3] w-[34%] border border-ember/35 bg-background/95 px-1.5 py-1.5 text-right shadow-sm">
                <span className="block text-[clamp(0.5rem,2vw,0.65rem)] font-semibold uppercase leading-none tracking-[0.08em] text-foreground">
                  {t("hero.calloutHanger")}
                </span>
                <span className="mt-1 block border-t border-foreground/10 pt-1 text-[clamp(0.5rem,1.45vw,0.625rem)] font-medium uppercase leading-none tracking-[0.08em] text-muted-foreground">
                  {t("hero.calloutHangerMethod")}
                </span>
              </span>
              <span className="absolute right-[2%] top-[61%] z-[3] w-[34%] border border-ember/35 bg-background/95 px-1.5 py-1.5 text-right shadow-sm">
                <span className="block text-[clamp(0.5rem,2vw,0.65rem)] font-semibold uppercase leading-none tracking-[0.08em] text-foreground">
                  {t("hero.calloutBanner")}
                </span>
                <span className="mt-1 block border-t border-foreground/10 pt-1 text-[clamp(0.5rem,1.45vw,0.625rem)] font-medium uppercase leading-none tracking-[0.08em] text-muted-foreground">
                  {t("hero.calloutBannerMethod")}
                </span>
              </span>
            </div>
            <p
              className="animate-fade-up hidden max-w-md text-sm font-medium leading-relaxed text-foreground md:block md:border-l md:border-ember/40 md:pl-5 lg:text-xl"
              style={{ animationDelay: "700ms" }}
            >
              {t("hero.sub")}
            </p>

            <div
              className="animate-fade-up pt-1 sm:pt-2 md:pt-4"
              style={{ animationDelay: "950ms" }}
            >
              <Link
                to="/drops"
                className="inline-flex min-h-14 items-center justify-center gap-3 bg-[var(--cta-bg)] px-7 py-4 text-xs font-semibold uppercase tracking-[0.18em] text-background shadow-md shadow-foreground/10 transition-[transform,filter,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:brightness-105 hover:shadow-lg active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-9 sm:text-sm"
              >
                {t("hero.cta")}
              </Link>
            </div>
          </div>

          <div className="animate-fade-in relative mx-auto hidden aspect-[560/660] w-full max-w-[560px] items-center justify-center md:flex">
            <div
              aria-hidden="true"
              className="absolute inset-[8%] rounded-full bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--ember)_14%,transparent)_0%,transparent_68%)]"
            />
            <div aria-hidden="true" className="absolute inset-x-[9%] top-[8%] bottom-[8%] border border-foreground/10" />
            <img
              src={heroPennant}
              alt="Black hanging pennant with the HOUSE OF FLAGS geometric emblem"
              fetchPriority="high"
              className="relative z-[1] h-full w-full object-contain drop-shadow-[0_24px_24px_rgb(0_0_0/0.18)]"
            />
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[2] h-full w-full overflow-visible text-ember/80"
              viewBox="0 0 560 660"
              preserveAspectRatio="none"
              fill="none"
            >
              <path d="M150 88 L270 48" stroke="currentColor" strokeWidth="1.25" />
              <circle cx="270" cy="48" r="2.5" fill="currentColor" />
              <path d="M437 220 L421 183" stroke="currentColor" strokeWidth="1.25" />
              <circle cx="421" cy="183" r="2.5" fill="currentColor" />
              <path d="M437 411 L397 410" stroke="currentColor" strokeWidth="1.25" />
              <circle cx="397" cy="410" r="2.5" fill="currentColor" />
            </svg>
            <div className="absolute left-[3%] top-[12%] z-[3] w-[128px] border border-ember/35 bg-background/95 px-2.5 py-2 text-left shadow-sm">
              <p className="text-[clamp(0.7rem,1.05vw,0.9rem)] font-semibold uppercase leading-none tracking-[0.1em] text-foreground">
                {t("hero.calloutSupport")}
              </p>
              <p className="mt-1 border-t border-foreground/10 pt-1 text-[9px] font-medium uppercase leading-none tracking-[0.16em] text-muted-foreground">
                {t("hero.calloutSupportMethod")}
              </p>
            </div>
            <div className="absolute right-[2%] top-[32%] z-[3] w-[112px] border border-ember/35 bg-background/95 px-2.5 py-2 text-right shadow-sm">
              <p className="text-[clamp(0.7rem,1.05vw,0.9rem)] font-semibold uppercase leading-none tracking-[0.1em] text-foreground">
                {t("hero.calloutHanger")}
              </p>
              <p className="mt-1 border-t border-foreground/10 pt-1 text-[9px] font-medium uppercase leading-none tracking-[0.16em] text-muted-foreground">
                {t("hero.calloutHangerMethod")}
              </p>
            </div>
            <div className="absolute right-[2%] top-[61%] z-[3] w-[112px] border border-ember/35 bg-background/95 px-2.5 py-2 text-right shadow-sm">
              <p className="text-[clamp(0.7rem,1.05vw,0.9rem)] font-semibold uppercase leading-none tracking-[0.12em] text-foreground">
                {t("hero.calloutBanner")}
              </p>
              <p className="mt-1 border-t border-foreground/10 pt-1 text-[9px] font-medium uppercase leading-none tracking-[0.16em] text-muted-foreground">
                {t("hero.calloutBannerMethod")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PHILOSOPHY BANNER */}
      <section className="border-b hairline">
        <div className="mx-auto max-w-[1200px] px-6 py-20 text-center md:px-10 md:py-28">
          <p className="text-xs uppercase tracking-[0.35em] ember-text">{t("banner.tag")}</p>
          <p className="mt-8 font-display text-3xl leading-[1.15] text-balance md:text-5xl">
            {t("banner.line1")}
            <br />
            <span className="ember-text">{t("banner.line3")}</span>
          </p>
        </div>
      </section>

      {/* DROP 001 — live catalog from Supabase */}
      <section id="drop-001" className="mx-auto max-w-[1600px] px-6 pt-32 pb-4 md:px-10 md:py-32">
        <div className="mb-20 flex flex-col items-stretch justify-between gap-6 xl:flex-row xl:items-end">
          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-muted-foreground">
              {t("drop.tag")}
            </p>
            <h2 className="mt-6 font-display text-4xl sm:text-6xl md:text-7xl">
              {t("drop.title")}
            </h2>
          </div>
          {products.length !== 0 ? (
            <p className="max-w-md text-base leading-relaxed text-muted-foreground md:text-lg">
              {t("drop.intro")}
            </p>
          ) : (
            <></>
          )}
        </div>

        {products.length === 0 ? (
          <p className="text-base text-muted-foreground">{t("home.empty")}</p>
        ) : (
          <div className="space-y-20">
            {homeFeatured && (
              <ProductBuyCard
                product={homeFeatured}
                publicDiscountPercent={publicDiscount?.discountValue ?? 0}
              />
            )}

            {gridProducts.length > 0 && (
              <div className="grid grid-cols-1 gap-x-6 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
                {gridProducts.map((product, index) => (
                  <div
                    key={product.slug}
                    className={index >= mobileGridLimit ? "hidden lg:block" : ""}
                  >
                    <ProductCard
                      product={product}
                      index={index}
                      comingSoon={product.status === "coming_soon"}
                      publicDiscountPercent={publicDiscount?.discountValue ?? 0}
                      prioritizeFirstImage={false}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {products.length > 0 && (
          <div className="mt-16 flex justify-center">
            <Link
              to="/drops"
              className="inline-flex min-h-12 items-center justify-center gap-3 bg-foreground px-7 py-3 text-xs font-medium uppercase tracking-[0.2em] text-background transition-opacity hover:opacity-90"
            >
              {t("product.viewAll")}
            </Link>
          </div>
        )}
      </section>

      {/* PHILOSOPHY */}
      <section className="relative mx-auto max-w-[900px] px-6 pt-8 pb-32 text-center md:px-10 md:py-32">
        <p className="text-xs uppercase tracking-[0.35em] text-muted-foreground">
          {t("philosophy.tag")}
        </p>
        <p className="mt-12 font-display text-4xl leading-[1.15] text-balance md:text-6xl">
          {t("philosophy.h1a")}
          <br />
          <span className="ember-text">{t("philosophy.h1c")}</span>
          <br />
          {t("philosophy.h1d")}
        </p>
        <div className="mx-auto mt-16 h-px w-24 bg-foreground/20" />
        <p className="mt-12 mx-auto max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">
          {t("philosophy.body")}
        </p>
      </section>

      {/* DROP SYSTEM */}
      <section className="border-y hairline">
        <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-12 px-6 py-32 md:grid-cols-2 md:px-10">
          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-muted-foreground">
              {t("system.tag")}
            </p>
            <h2 className="mt-6 font-display text-4xl leading-[0.95] sm:text-5xl md:text-7xl">
              {t("system.titleA")}
              <br />
              <span className="ember-text">{t("system.titleB")}</span>
            </h2>
          </div>
          <div className="flex flex-col justify-center gap-8 text-base leading-relaxed text-muted-foreground md:text-lg">
            <p>{t("system.p1")}</p>
            <p>{t("system.p2")}</p>
          </div>
        </div>
      </section>
    </>
  );
}