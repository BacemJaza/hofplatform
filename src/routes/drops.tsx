import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { ProductsLoading } from "@/components/products-loading";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/use-language";
import { formatCategoryLabel, prioritizeProductsByStock, type Product } from "@/lib/products";
import { getProducts } from "@/lib/products.server";
import { getActivePublicDiscount } from "@/lib/discounts.functions.server";

export const Route = createFileRoute("/drops")({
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

type AvailabilityFilter = "all" | "in_stock" | "pre_order" | "coming_soon";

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
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function productMatchesAvailability(
  product: Product,
  availability: AvailabilityFilter,
): boolean {
  switch (availability) {
    case "in_stock":
      return product.status === "active" && product.is_active && product.quantity > 0;
    case "pre_order":
      return product.status === "active" && product.is_active && product.quantity <= 0;
    case "coming_soon":
      return product.status === "coming_soon";
    default:
      return true;
  }
}

function productMatchesCategories(product: Product, categories: string[]): boolean {
  return (
    categories.length === 0 ||
    categories.includes(formatCategoryLabel(product.label))
  );
}

function Drops() {
  const { products, publicDiscount } = Route.useLoaderData();
  const t = useT();
  const [query, setQuery] = useState("");
  const [availability, setAvailability] = useState<AvailabilityFilter>("all");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const categories = Array.from(
    new Set(
      products
        .map((product) => formatCategoryLabel(product.label))
        .filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const filteredProducts = products
    .filter(
      (product) =>
        productMatchesQuery(product, query) &&
        productMatchesAvailability(product, availability) &&
        productMatchesCategories(product, selectedCategories),
    );
  const drops = groupProductsIntoDrops(filteredProducts);
  const activeFilterCount =
    Number(availability !== "all") + selectedCategories.length;
  const hasSearchOrFilters = Boolean(query.trim()) || activeFilterCount > 0;
  const resultsLabel =
    filteredProducts.length === 1
      ? t("drops.resultsSingular")
      : t("drops.resultsPlural");

  return (
    <div className="pt-32">
      <section className="mx-auto max-w-[1200px] px-6 py-16 md:px-10">
        <p className="text-[10px] uppercase tracking-[0.5em] text-muted-foreground">
          {t("drops.archive")}
        </p>
        <h1 className="mt-8 font-display text-[clamp(2.5rem,10vw,6rem)] leading-[0.95] md:text-8xl">
          {t("drops.title")}
        </h1>
        <p className="mt-8 max-w-md text-sm leading-relaxed text-muted-foreground">
          {t("drops.intro")}
        </p>

        <div className="mt-12 border-y hairline py-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative min-w-0 flex-1">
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

            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-12 shrink-0 items-center justify-center gap-3 border hairline bg-background px-4 text-xs font-medium uppercase tracking-[0.16em] transition-colors hover:border-foreground/40 hover:bg-foreground/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember/40 sm:h-14"
                >
                  <SlidersHorizontal aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                  <span>{t("drops.filters")}</span>
                  {activeFilterCount > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center bg-foreground px-1 text-[10px] text-background">
                      {activeFilterCount}
                    </span>
                  )}
                  <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                collisionPadding={{ top: 88, bottom: 16, left: 16, right: 16 }}
                sideOffset={8}
                className="max-h-[calc(100dvh-6rem)] w-64 overflow-y-auto overscroll-contain border-foreground/10 bg-popover p-2 shadow-xl"
              >
                <DropdownMenuLabel className="px-3 py-2 text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                  {t("drops.availability")}
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={availability}
                  onValueChange={(value) => {
                    if (
                      value === "all" ||
                      value === "in_stock" ||
                      value === "pre_order" ||
                      value === "coming_soon"
                    ) {
                      setAvailability(value);
                    }
                  }}
                >
                  <DropdownMenuRadioItem value="all" className="py-2.5 text-sm">
                    {t("drops.allDesigns")}
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="in_stock" className="py-2.5 text-sm">
                    {t("drops.inStock")}
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="pre_order" className="py-2.5 text-sm">
                    {t("drops.preOrder")}
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="coming_soon" className="py-2.5 text-sm">
                    {t("drops.coming")}
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>

                <DropdownMenuSeparator className="my-2" />
                <DropdownMenuLabel className="px-3 py-2 text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                  {t("drops.categories")}
                </DropdownMenuLabel>
                <div className="max-h-56 overflow-y-auto">
                  {categories.map((category) => (
                    <DropdownMenuCheckboxItem
                      key={category}
                      checked={selectedCategories.includes(category)}
                      onCheckedChange={(checked) => {
                        setSelectedCategories((current) => {
                          if (checked === true) {
                            return current.includes(category)
                              ? current
                              : [...current, category];
                          }
                          return current.filter((value) => value !== category);
                        });
                      }}
                      className="py-2.5 text-sm"
                    >
                      {category}
                    </DropdownMenuCheckboxItem>
                  ))}
                </div>

                {activeFilterCount > 0 && (
                  <>
                    <DropdownMenuSeparator className="my-2" />
                    <DropdownMenuItem
                      onSelect={() => {
                        setAvailability("all");
                        setSelectedCategories([]);
                      }}
                      className="cursor-pointer justify-center py-2 text-xs uppercase tracking-[0.16em] text-muted-foreground focus:text-foreground"
                    >
                      {t("drops.clearFilters")}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <p
            aria-live="polite"
            className="mt-3 text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
          >
            {resultsLabel.replace("{count}", String(filteredProducts.length))}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 pb-24 md:px-10">
        <div className="border-t hairline">
          {drops.length === 0 ? (
            <p className="py-14 text-sm text-muted-foreground">
              {hasSearchOrFilters ? t("drops.noResults") : t("drops.empty")}
            </p>
          ) : (
            drops.map((d) => (
              <div
                key={d.code + d.name}
                className="border-b hairline py-10"
              >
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
                      ● {d.status === "Live"
                        ? t("drops.live")
                        : d.status === "Coming"
                          ? t("drops.coming")
                          : t("drops.archiveStatus")}
                    </p>
                    {d.date ? (
                      <p className="mt-2 text-muted-foreground">{d.date}</p>
                    ) : null}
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
      </section>
    </div>
  );
}
