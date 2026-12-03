import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { useCart } from "@/stores/cart-store";
import { toast } from "sonner";
import { formatTND, parsePrice } from "@/lib/price";
import { useT } from "@/hooks/use-language";
import { ProductsLoading } from "@/components/products-loading";
import { getActiveProducts, getProductBySlug } from "@/lib/products.server";
import {
  canPreOrder,
  discountedPrice,
  formatCategoryLabel,
  productImages,
} from "@/lib/products";
import { getActivePublicDiscount } from "@/lib/discounts.functions.server";
import { ProductImage } from "@/components/product-image";
import { ProductSaleBadge } from "@/components/product-sale-badge";
import { calculateDiscountAmount } from "@/lib/discounts";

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
      <Link to="/drops" className="mt-2 text-xs uppercase tracking-[0.3em] underline-offset-8 hover:underline">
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
      <Link to="/drops" className="text-xs uppercase tracking-[0.3em] underline-offset-8 hover:underline">
        {t("common.backToCollection")}
      </Link>
    </div>
  );
}

function ProductPage() {
  const { product, others, publicDiscount } = Route.useLoaderData();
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

  const onAdd = () => {
    add(product, { withSupport, supportQty: withSupport ? 1 : 0 });
    toast(`${product.name} — ${t("product.toastAdded")}`, {
      description: t("product.toastDescription"),
      toasterId: "cart-feedback",
    });
  };

  return (
    <article className="pt-24">
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-12 px-6 py-12 md:grid-cols-2 md:gap-16 md:px-10 md:py-20">
        {/* Gallery */}
        <div className="space-y-4">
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
            <div className="flex gap-2 overflow-x-auto pb-1">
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
          )}

          <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
            {t("product.spec")}
          </p>
        </div>

        {/* Info */}
        <div className="md:sticky md:top-28 md:self-start">
          <p className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">
            HOUSE OF FLAGS / Collection 001 /{" "}
            <span className="normal-case">{formatCategoryLabel(product.label)}</span>
          </p>
          <h1 className="mt-6 font-display text-7xl md:text-8xl">{product.name}</h1>

          <div className="mt-8 flex items-baseline gap-4">
            {hasSale ? (
              <>
                <span className="text-sm text-muted-foreground line-through">{formatTND(product.price)}</span>
                <span className="font-display text-3xl text-foreground">{formatTND(saleUnitPrice)}</span>
              </>
            ) : (
              <span className="font-display text-3xl">{formatTND(product.price)}</span>
            )}
            <span className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
              {t("cart.shippingNote")}
            </span>
          </div>
          {hasSale && (
            <div className="mt-3">
              <ProductSaleBadge discountPercent={saleDiscountPercent} />
            </div>
          )}

          <div className="mt-10 flex flex-wrap gap-2">
            {product.tags.map((tag: string) => (
              <span
                key={tag}
                className="border hairline px-3 py-1.5 text-[10px] uppercase tracking-[0.3em] text-muted-foreground"
              >
                {tag}
              </span>
            ))}
          </div>

          <p className="mt-10 max-w-md text-sm leading-relaxed text-muted-foreground">
            {product.story}
          </p>

          {product.support.enabled && (
            <fieldset className="mt-10 max-w-md space-y-3">
              <legend className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                {t("support.question")}
              </legend>
              <label className="flex cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={withSupport}
                  onChange={(event) => setWithSupport(event.target.checked)}
                  className="accent-foreground"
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
            className="mt-12 w-full border hairline py-5 px-4 text-[10px] uppercase tracking-[0.2em] transition-colors hover:bg-foreground hover:text-background sm:text-xs sm:tracking-[0.3em] md:w-auto md:px-16"
          >
            {canPreOrder(product) ? t("product.addPreOrder") : t("cart.add")} — {priceTND}
          </button>

          <div className="mt-12 border-t hairline pt-8 text-xs leading-relaxed text-muted-foreground">
            <p className="uppercase tracking-[0.3em] text-foreground">{t("product.details")}</p>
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
        <section className="mx-auto max-w-[1600px] px-6 py-24 md:px-10">
          <div className="mb-12 flex items-end justify-between">
            <p className="text-[10px] uppercase tracking-[0.5em] text-muted-foreground">
              {t("product.more")}
            </p>
            <Link to="/drops" className="text-[10px] uppercase tracking-[0.3em] hover:text-foreground">
              {t("product.viewAll")}
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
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
