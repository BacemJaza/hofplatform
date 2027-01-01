import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";
import { discountedPrice, type Product } from "@/lib/products";
import { formatCategoryLabel, pickHoverImage, productImages } from "@/lib/products";
import { formatTND, parsePrice } from "@/lib/price";
import { calculateDiscountAmount } from "@/lib/discounts";
import { useT } from "@/hooks/use-language";
import { ProductImage } from "@/components/product-image";
import { ProductSaleBadge } from "@/components/product-sale-badge";
import { useCart } from "@/stores/cart-store";
import { trackMetaEvent } from "@/lib/meta-pixel";

export function ProductCard({
  product,
  index,
  comingSoon = false,
  publicDiscountPercent = 0,
  prioritizeFirstImage = true,
}: {
  product: Product;
  index: number;
  comingSoon?: boolean;
  publicDiscountPercent?: number;
  prioritizeFirstImage?: boolean;
}) {
  const t = useT();
  const add = useCart((state) => state.add);
  const images = productImages(product);
  const [displaySrc, setDisplaySrc] = useState(images[0] ?? product.image);
  const hoverSrcRef = useRef<string | null>(null);
  const supportPrice = product.support.enabled ? parsePrice(product.support.price) : 0;
  const basePrice = parsePrice(product.price) + supportPrice;
  const saleSubtotal = discountedPrice(product.price, product.discount_percent) + supportPrice;
  const salePrice =
    saleSubtotal - calculateDiscountAmount(saleSubtotal, "percentage", publicDiscountPercent);
  const hasSale = salePrice < basePrice;
  const saleDiscountPercent = hasSale ? Math.round(((basePrice - salePrice) / basePrice) * 100) : 0;

  const onEnter = () => {
    if (comingSoon) return;
    const hover = pickHoverImage(images);
    hoverSrcRef.current = hover;
    if (hover) setDisplaySrc(hover);
  };

  const onLeave = () => {
    hoverSrcRef.current = null;
    setDisplaySrc(images[0] ?? product.image);
  };

  const image = (
    <div
      className="relative aspect-[3/4] overflow-hidden bg-card sm:aspect-[4/5]"
      onMouseEnter={onEnter}
    >
      <ProductImage
        src={displaySrc}
        alt={t("product.imageAlt").replace("{name}", product.name)}
        loading={prioritizeFirstImage && index === 0 ? "eager" : "lazy"}
        fetchPriority={prioritizeFirstImage && index === 0 ? "high" : "auto"}
        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
        className={`h-full w-full object-cover duration-700 ease-out ${
          comingSoon ? "scale-105 blur-xl grayscale" : "group-hover:scale-105"
        }`}
      />
      <div className="absolute duration-700 group-hover:opacity-30" />

      {comingSoon && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/50 px-4 text-center backdrop-blur-sm">
          <p className="text-xs font-medium uppercase tracking-[0.3em] ember-text">
            {t("product.preview")}
          </p>
          <p className="mt-4 font-display text-2xl uppercase leading-tight tracking-[0.08em] text-foreground sm:text-3xl sm:tracking-[0.1em]">
            {t("drop.comingSoon")}
          </p>
          <span className="mt-4 inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] ember-text">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-ember" />
            {t("drops.coming")}
          </span>
        </div>
      )}

      {!comingSoon && (
        <>
          <div className="absolute left-4 top-4 text-xs uppercase tracking-[0.2em] text-muted-foreground">
            /0{product.slug.length % 7}
          </div>
          <div className="absolute right-4 top-4 text-xs uppercase tracking-[0.2em] ember-text">
            ● {t("product.limited")}
          </div>
          {hasSale && (
            <div className="absolute bottom-4 left-4">
              <ProductSaleBadge discountPercent={saleDiscountPercent} />
            </div>
          )}
        </>
      )}
    </div>
  );

  const details = (
    <div className="mt-4 flex min-w-0 items-start justify-between gap-3 sm:gap-4">
      <div className="min-w-0">
        <h3
          className={`wrap-break-word font-display text-lg sm:text-xl ${comingSoon ? "text-muted-foreground" : ""}`}
        >
          {comingSoon ? "—" : product.name}
        </h3>
        <p className="mt-1 text-xs uppercase tracking-[0.2em] text-muted-foreground">
          {comingSoon ? (
            t("drop.comingSoon")
          ) : (
            <span className="normal-case">{formatCategoryLabel(product.label)}</span>
          )}
        </p>
        {!comingSoon && product.support.enabled && (
          <p className="mt-1 text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
            {t("support.with")} — {product.support.name}
          </p>
        )}
      </div>
      <p
        className={`flex shrink-0 flex-wrap items-baseline gap-2 font-display text-base transition-colors sm:text-lg ${
          comingSoon
            ? "text-muted-foreground/50"
            : "text-muted-foreground group-hover:text-foreground"
        }`}
      >
        {comingSoon ? (
          "—"
        ) : hasSale ? (
          <>
            <span className="text-xs line-through">{formatTND(basePrice)}</span>
            <span className="ember-text">{formatTND(salePrice)}</span>
          </>
        ) : (
          formatTND(basePrice)
        )}
      </p>
    </div>
  );

  if (comingSoon) {
    return (
      <div
        aria-disabled="true"
        className="block cursor-not-allowed select-none opacity-90 animate-fade-up"
        style={{ animationDelay: `${index * 80}ms` }}
      >
        {image}
        {details}
      </div>
    );
  }

  return (
    <article className="animate-fade-up" style={{ animationDelay: `${index * 80}ms` }}>
      <div className="relative" onMouseLeave={onLeave}>
        <Link to="/product/$slug" params={{ slug: product.slug }} className="group block">
          {image}
        </Link>
        <button
          type="button"
          onClick={() => {
            add(product);
            trackMetaEvent("AddToCart", {
              content_ids: [product.slug],
              content_type: "product",
              contents: [{ id: product.slug, quantity: 1 }],
              value: salePrice,
              currency: "TND",
            });
          }}
          aria-label={`${t("cart.add")}: ${product.name}`}
          title={t("cart.add")}
          className="absolute bottom-3 right-3 z-10 inline-flex min-h-11 items-center justify-center gap-2 bg-background/95 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-foreground shadow-md transition-[transform,background-color,color] duration-300 ease-out hover:scale-[1.03] hover:bg-[var(--cta-bg)] hover:text-background active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember sm:bottom-4 sm:right-4 sm:px-4"
        >
          <ShoppingBag aria-hidden="true" className="size-4" />
          <span>{t("cart.add")}</span>
        </button>
      </div>
      <Link to="/product/$slug" params={{ slug: product.slug }} className="group block">
        {details}
      </Link>
    </article>
  );
}
