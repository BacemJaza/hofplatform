import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Search, X } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { ProductsLoading } from "@/components/products-loading";
import { useT } from "@/hooks/use-language";
import { formatCategoryLabel, prioritizeProductsByStock, type Product } from "@/lib/products";
import { getProducts } from "@/lib/products.server";
import { getActivePublicDiscount } from "@/lib/discounts.functions.server";

export const Route = createFileRoute("/drops")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : undefined,
  }),
  loader: async () => {
    const [loadedProducts, publicDiscount] = await Promise.all([
      getProducts(),
      getActivePublicDiscount(),
    ]);
    const products = prioritizeProductsByStock(loadedProducts);
    return { products, publicDiscount };
  },
  pendingComponent: ProductsLoading,
  head: () => ({
    meta: [
      { title: "Collections — HOUSE OF FLAGS" },
      {
        name: "description",
        content:
          "Explore current and upcoming designs from HOUSE OF FLAGS. View the collection and product availability.",
      },
      { property: "og:title", content: "Collections — HOUSE OF FLAGS" },
      {
        property: "og:description",
        content: "Discover the HOUSE OF FLAGS collection and explore available designs.",
      },
    ],
  }),
  component: Drops,
});

type DropGroup = {
  code: string;
  name: string;
  status: "Live" | "Coming" | "Archive";
  date: string;
  desc: string;
  designs: Product[];
};

function groupProductsIntoDrops(products: Product[]): DropGroup[] {
  const byLabel = new Map<string, Product[]>();

  for (const product of products) {
    const label = formatCategoryLabel(product.label) || "Untitled";
    const existing = byLabel.get(label);
    if (existing) {
      existing.push(product);
    } else {
      byLabel.set(label, [product]);
    }
  }

  return Array.from(byLabel.entries()).map(([name, designs], index) => {
    const hasLive = designs.some((d) => d.status === "active");
    return {
      code: String(index + 1).padStart(3, "0"),
      name,
      status: hasLive ? "Live" : "Coming",
      date: "",
      desc: "",
      designs,
    };
  });
}

function productMatchesQuery(product: Product, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  return [product.name, product.label, ...product.tags].some((value) =>
    normalizeSearchText(value).includes(q),
  );
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function productMatchesCategories(product: Product, categories: string[]): boolean {
  return categories.length === 0 || categories.includes(formatCategoryLabel(product.label));
}

function Drops() {
  const { products, publicDiscount } = Route.useLoaderData();
  const { q } = Route.useSearch();
  const navigate = useNavigate();
  const t = useT();
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const query = q ?? "";
  const setQuery = (value: string) => {
    void navigate({
      to: "/drops",
      search: { q: value || undefined },
      replace: true,
      resetScroll: false,
    });
  };
  const categories = Array.from(
    new Set(products.map((product) => formatCategoryLabel(product.label)).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));

  const filteredProducts = products.filter(
    (product) =>
      productMatchesQuery(product, query) &&
        productMatchesCategories(product, selectedCategories),
  );
  const drops = groupProductsIntoDrops(filteredProducts);
  const activeFilterCount = selectedCategories.length;
  const hasSearchOrFilters = Boolean(query.trim()) || activeFilterCount > 0;
  const resultsLabel =
    filteredProducts.length === 1 ? t("drops.resultsSingular") : t("drops.resultsPlural");
  const categoryCounts = categories.map((category) => ({
    name: category,
    count: products.filter((product) => formatCategoryLabel(product.label) === category).length,
  }));

  return (
    <div className="pt-24 md:pt-32">
      <section className="mx-auto max-w-[1200px] px-4 pt-8 pb-0 sm:px-6 sm:pt-12 md:px-10 md:py-16">
        <p className="text-[10px] uppercase tracking-[0.5em] text-muted-foreground">
          {t("drops.archive")}
        </p>
        <h1 className="mt-5 font-display text-[clamp(2.5rem,10vw,6rem)] leading-[0.95] sm:mt-8 md:text-8xl">
          {t("drops.title")}
        </h1>
        <p className="mt-5 max-w-md text-sm leading-relaxed text-muted-foreground sm:mt-8">
          {t("drops.intro")}
        </p>

        <div className="mt-8 border-y hairline py-3 sm:mt-12 sm:py-4">
          <div className="relative min-w-0">
            <label htmlFor="drops-search" className="sr-only">
              {t("drops.searchLabel")}
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="drops-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("drops.searchPlaceholder")}
              enterKeyHint="search"
              className="h-12 w-full appearance-none border hairline bg-card/40 pl-11 pr-11 text-sm tracking-wide text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-ember/60 focus:outline-none focus:ring-1 focus:ring-ember/30 sm:h-14"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t("drops.clearSearch")}
                className="absolute right-3 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            )}
          </div>

          <p
            aria-live="polite"
            className="mt-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:mt-3"
          >
            {resultsLabel.replace("{count}", String(filteredProducts.length))}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1600px] px-4 pb-16 sm:px-6 sm:pb-24 md:px-10">
        <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
          <aside className="h-fit border-y hairline py-4 sm:py-5 lg:sticky lg:top-24 lg:border-y-0 lg:border-r lg:py-1 lg:pr-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base uppercase tracking-[0.08em]">
                {t("drops.categories")}
                {activeFilterCount > 0 && (
                  <span className="ml-2 inline-flex size-5 items-center justify-center bg-foreground text-[9px] text-background">
                    {activeFilterCount}
                  </span>
                )}
              </h2>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCategories([])}
                  className="min-h-9 px-2 text-[9px] uppercase tracking-[0.16em] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
                >
                  {t("drops.clearFilters")}
                </button>
              )}
            </div>
            <div className="mt-4 border-t hairline pt-3 lg:mt-5">
              {categoryCounts.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">
                  {categoryCounts.map(({ name, count }) => {
                    const selected = selectedCategories.includes(name);
                    return (
                      <label
                        key={name}
                        className={`flex min-h-11 min-w-0 cursor-pointer items-center justify-between gap-3 border px-3 py-2 text-xs transition-colors focus-within:ring-2 focus-within:ring-ember ${
                          selected
                            ? "border-foreground bg-foreground text-background"
                            : "hairline text-muted-foreground hover:border-foreground/30 hover:bg-foreground/[0.04] hover:text-foreground"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={(event) => {
                              setSelectedCategories((current) =>
                                event.target.checked
                                  ? [...current, name]
                                  : current.filter((value) => value !== name),
                              );
                            }}
                            className="sr-only"
                          />
                          <span className="min-w-0 break-words">{name}</span>
                        </span>
                        <span className="shrink-0 text-[10px] tabular-nums opacity-65">{count}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="py-2 text-xs text-muted-foreground">{t("drops.empty")}</p>
              )}
            </div>
          </aside>

          <div className="min-w-0 md:border-t hairline">
          {drops.length === 0 ? (
            <p className="py-14 text-sm text-muted-foreground">
              {hasSearchOrFilters ? t("drops.noResults") : t("drops.empty")}
            </p>
          ) : (
            drops.map((d) => (
              <div key={d.code + d.name} className="border-b hairline py-10">
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-2 sm:flex sm:items-center sm:justify-between">
                  <div className="row-span-2 w-fit font-display text-xl text-muted-foreground sm:text-2xl md:text-3xl">
                    /{d.code}
                  </div>
                  <div className="min-w-0">
                    <h2 className="break-words font-display text-xl leading-tight sm:text-2xl md:text-3xl">
                      {d.name}
                    </h2>
                    <p className="mt-3 max-w-sm text-sm text-muted-foreground w-fit">{d.desc}</p>
                  </div>
                  <div className="col-start-2 w-fit text-left text-[9px] uppercase tracking-[0.16em] sm:col-auto sm:text-right sm:text-[10px] sm:tracking-[0.3em]">
                    <p
                      className={`whitespace-nowrap ${
                        d.status === "Live"
                          ? "ember-text"
                          : d.status === "Coming"
                            ? "text-foreground"
                            : "text-muted-foreground"
                      }`}
                    >
                      ●{" "}
                      {d.status === "Live"
                        ? t("drops.live")
                        : d.status === "Coming"
                          ? t("drops.coming")
                          : t("drops.archiveStatus")}
                    </p>
                    {d.date ? <p className="mt-2 text-muted-foreground">{d.date}</p> : null}
                  </div>
                </div>

                {d.designs.length > 0 && (
                  <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                    {d.designs.map((product, index) => (
                      <ProductCard
                        key={product.slug}
                        product={product}
                        index={index}
                        comingSoon={product.status === "coming_soon"}
                        publicDiscountPercent={publicDiscount?.discountValue ?? 0}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          </div>
        </div>
      </section>
    </div>
  );
}