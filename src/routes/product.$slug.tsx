import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/stores/cart-store";
import { toast } from "sonner";
import { formatTND, parsePrice } from "@/lib/price";
import { useT } from "@/hooks/use-language";
import { ProductsLoading } from "@/components/products-loading";
import { getActiveProducts, getProductBySlug } from "@/lib/products.server";
import { canPreOrder, discountedPrice, formatCategoryLabel, productImages } from "@/lib/products";
import { getActivePublicDiscount } from "@/lib/discounts.functions.server";
import { ProductImage } from "@/components/product-image";
import { ProductSaleBadge } from "@/components/product-sale-badge";
import { calculateDiscountAmount } from "@/lib/discounts";
import { trackMetaEvent } from "@/lib/meta-pixel";

export const Route = createFileRoute("/product/$slug")({
  loader: async ({ params }) => {
    const [product, products, publicDiscount] = await Promise.all([
      getProductBySlug({ data: params.slug }),
      getActiveProducts(),
      getActivePublicDiscount(),
    ]);

    if (!product || !product.is_active) throw notFound();

    return {
      product,
      others: products.filter((p) => p.slug !== product.slug).slice(0, 3),
      publicDiscount,
    };
  },
  pendingComponent: ProductsLoading,
  head: ({ loaderData }) => {
    const p = loaderData?.product;
    if (!p) return { meta: [{ title: "Product unavailable — HOUSE OF FLAGS" }] };
    return {
      meta: [
        { title: `${p.name} — HOUSE OF FLAGS | Collection 001` },
        { name: "description", content: p.story.slice(0, 155) },
        { property: "og:title", content: `${p.name} — HOUSE OF FLAGS` },
        { property: "og:description", content: p.story.slice(0, 155) },
        { property: "og:image", content: p.image },
        { property: "twitter:image", content: p.image },
      ],
    };
  },
  errorComponent: ProductError,
  notFoundComponent: ProductNotFound,
  component: ProductPage,
});

function ProductError({ error }: { error: unknown }) {
  const t = useT();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-display text-4xl">{t("product.errorTitle")}</p>
      <p className="text-sm text-muted-foreground">{t("product.errorBody")}</p>
      {import.meta.env.DEV && error instanceof Error && error.message && (
        <pre className="mt-2 max-h-40 max-w-lg overflow-auto rounded-md bg-muted p-3 text-left font-mono text-xs text-destructive">
          {error.message}
        </pre>
      )}
      <Link
        to="/drops"
        className="mt-2 text-xs uppercase tracking-[0.3em] underline-offset-8 hover:underline"
      >
        {t("common.backToCollection")}
      </Link>
    </div>
  );
}

function ProductNotFound() {
  const t = useT();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="font-display text-6xl">{t("common.unavailable")}</p>
      <Link
        to="/drops"
        className="text-xs uppercase tracking-[0.3em] underline-offset-8 hover:underline"
      >
        {t("common.backToCollection")}
      </Link>
    </div>
  );
}

function ProductPage() {
  const { product, others, publicDiscount } = Route.useLoaderData();
  const viewedProduct = useRef<string | null>(null);
  const images = productImages(product);
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [withSupport, setWithSupport] = useState(false);
  const add = useCart((s) => s.add);
  const t = useT();

  const activeImage = images[activeIndex] ?? product.image;
  const supportExtra =
    product.support.enabled && withSupport ? parsePrice(product.support.price) : 0;
  const publicDiscountPercent = publicDiscount?.discountValue ?? 0;
  const saleUnitPrice = discountedPrice(
    discountedPrice(product.price, product.discount_percent),
    publicDiscountPercent,
  );
  const basePrice = Number(product.price) || 0;
  const hasSale = product.status === "active" && saleUnitPrice < basePrice;
  const saleDiscountPercent = hasSale
    ? Math.round(((basePrice - saleUnitPrice) / basePrice) * 100)
    : 0;
  const unitSubtotal = discountedPrice(product.price, product.discount_percent) + supportExtra;
  const unitTotal =
    unitSubtotal - calculateDiscountAmount(unitSubtotal, "percentage", publicDiscountPercent);
  const priceTND = formatTND(unitTotal);
  useEffect(() => {
    if (viewedProduct.current === product.slug) return;
    viewedProduct.current = product.slug;
    trackMetaEvent("ViewContent", {
      content_ids: [product.slug],
      content_name: product.name,
      content_type: "product",
      value: unitTotal,
      currency: "TND",
    });
  }, [product.name, product.slug, unitTotal]);

  const mobilePrice = (
    <div className="shrink-0 text-right md:hidden">
      {hasSale && (
        <p className="text-[10px] text-muted-foreground line-through">{formatTND(product.price)}</p>
      )}
      <p className="font-display text-2xl leading-none">
        {formatTND(hasSale ? saleUnitPrice : product.price)}
      </p>
      <p className="mt-1 max-w-36 text-[8px] uppercase leading-tight tracking-[0.08em] text-muted-foreground">
        {t("cart.shippingNote")}
      </p>
    </div>
  );

  const onAdd = () => {
    add(product, { withSupport, supportQty: withSupport ? 1 : 0 });
    trackMetaEvent("AddToCart", {
      content_ids: [product.slug],
      content_type: "product",
      contents: [{ id: product.slug, quantity: 1 }],
      value: unitTotal,
      currency: "TND",
    });
    toast(`${product.name} — ${t("product.toastAdded")}`, {
      description: t("product.toastDescription"),
      toasterId: "cart-feedback",
    });
  };

  return (
    <article className="pt-20 md:pt-24">
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-5 px-4 py-4 sm:gap-12 sm:px-6 sm:py-8 md:grid-cols-2 md:gap-16 md:px-10 md:py-20">
        {/* Gallery */}
        <div className="space-y-3 sm:space-y-4">
          <div className="md:hidden">
            <p className="text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
              {formatCategoryLabel(product.label)}
            </p>
            <h1 className="mt-2 max-w-3xl text-balance font-display text-4xl leading-[0.95]">
              {product.name}
            </h1>
          </div>

          <div
            className="relative aspect-[4/5] overflow-hidden bg-card cursor-zoom-in"
            onClick={() => setZoom((z) => !z)}
          >
            <ProductImage
              src={activeImage}
              alt={t("product.imageAlt").replace("{name}", product.name)}
              loading="eager"
              fetchPriority="high"
              sizes="(min-width: 768px) 50vw, 100vw"
              className={`h-full w-full object-cover transition-transform duration-[1200ms] ease-out ${
                zoom ? "scale-150" : "scale-100"
              }`}
            />
            <div className="absolute bottom-4 right-4 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
              {zoom ? t("product.tapShrink") : t("product.tapZoom")}
            </div>
          </div>

          {images.length > 1 && (
            <div className="flex items-center justify-between gap-3 md:block">
              <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
                {images.map((src, i) => (
                  <button
                    key={`${src}-${i}`}
                    type="button"
                    onClick={() => {
                      setActiveIndex(i);
                      setZoom(false);
                    }}
                    className={`relative h-16 w-14 shrink-0 overflow-hidden border transition-opacity sm:h-20 sm:w-16 ${
                      i === activeIndex
                        ? "border-foreground opacity-100"
                        : "hairline opacity-60 hover:opacity-100"
                    }`}
                    aria-label={t("product.viewImage").replace("{number}", String(i + 1))}
                    aria-current={i === activeIndex}
                  >
                    <ProductImage
                      src={src}
                      alt=""
                      width={64}
                      height={80}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      sizes="64px"
                    />
                  </button>
                ))}
              </div>
              {mobilePrice}
            </div>
          )}
          {images.length <= 1 && mobilePrice}
        </div>

        {/* Info */}
        <div className="md:sticky md:top-28 md:self-start">
          <p className="hidden text-[10px] uppercase tracking-[0.4em] text-muted-foreground md:block">
            HOUSE OF FLAGS / Collection 001 /{" "}
            <span className="normal-case">{formatCategoryLabel(product.label)}</span>
          </p>
          <h1 className="mt-6 hidden max-w-3xl text-balance font-display text-[clamp(2.5rem,6vw,6rem)] leading-[0.92] md:block">
            {product.name}
          </h1>

          <div className="mt-8 hidden flex-wrap items-baseline gap-4 md:flex">
            <div className="flex items-baseline gap-3">
              {hasSale ? (
                <>
                  <span className="text-sm text-muted-foreground line-through">
                    {formatTND(product.price)}
                  </span>
                  <span className="font-display text-3xl text-foreground">
                    {formatTND(saleUnitPrice)}
                  </span>
                </>
              ) : (
                <span className="font-display text-3xl">{formatTND(product.price)}</span>
              )}
            </div>
            <span className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
              {t("cart.shippingNote")}
            </span>
          </div>
          {hasSale && (
            <div className="mt-3 hidden md:block">
              <ProductSaleBadge discountPercent={saleDiscountPercent} />
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2 sm:mt-10">
            {product.tags.map((tag: string) => (
              <span
                key={tag}
                className="border hairline px-2.5 py-1.5 text-[9px] uppercase tracking-[0.15em] text-muted-foreground sm:px-3 sm:text-[10px] sm:tracking-[0.3em]"
              >
                {tag}
              </span>
            ))}
          </div>

          <p className="mt-6 max-w-md text-sm leading-7 text-muted-foreground sm:mt-10">
            {product.story}
          </p>

          {product.support.enabled && (
            <fieldset className="mt-7 max-w-md space-y-3 sm:mt-10">
              <legend className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                {t("support.question")}
              </legend>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={withSupport}
                  onChange={(event) => setWithSupport(event.target.checked)}
                  className="h-4 w-4 shrink-0 accent-foreground"
                />
                <span>
                  {t("support.with")} — {product.support.name}
                  {parsePrice(product.support.price) > 0
                    ? ` (+${formatTND(product.support.price)})`
                    : ""}
                </span>
              </label>
            </fieldset>
          )}

          <button
            type="button"
            onClick={onAdd}
            className="mt-8 flex min-h-14 w-full items-center justify-center bg-[var(--cta-bg)] px-4 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-background shadow-md shadow-foreground/10 transition-[transform,filter,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:brightness-105 hover:shadow-lg active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:mt-12 sm:py-5 sm:text-sm md:w-auto md:px-16"
          >
            {canPreOrder(product) ? t("product.addPreOrder") : t("cart.add")} — {priceTND}
          </button>

          <div className="mt-8 border-t hairline pt-6 text-xs leading-relaxed text-muted-foreground sm:mt-12 sm:pt-8">
            <p className="uppercase tracking-[0.2em] text-foreground sm:tracking-[0.3em]">
              {t("product.details")}
            </p>
            <ul className="mt-4 space-y-2">
              <li>— {t("product.featureFabric")}</li>
              <li>— {t("product.featureHardware")}</li>
              <li>— {t("product.detail.shipping")}</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Related — only when there are other active pieces */}
      {others.length > 0 && (
        <section className="mx-auto max-w-[1600px] px-4 py-16 sm:px-6 sm:py-24 md:px-10">
          <div className="mb-12 flex items-end justify-between">
            <p className="text-[10px] uppercase tracking-[0.5em] text-muted-foreground">
              {t("product.more")}
            </p>
            <Link
              to="/drops"
              className="text-[10px] uppercase tracking-[0.3em] hover:text-foreground"
            >
              {t("product.viewAll")}
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((p) => (
              <Link
                key={p.slug}
                to="/product/$slug"
                params={{ slug: p.slug }}
                className="group block"
              >
                <div className="relative aspect-[4/5] overflow-hidden bg-card">
                  <ProductImage
                    src={p.image}
                    alt={p.name}
                    width={1024}
                    height={1280}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-[1200ms] group-hover:scale-110"
                  />
                </div>
                <p className="mt-3 font-display text-lg">{p.name}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}