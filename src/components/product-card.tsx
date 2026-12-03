import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { discountedPrice, type Product } from "@/lib/products";
import { formatCategoryLabel, pickHoverImage, productImages } from "@/lib/products";
import { formatTND } from "@/lib/price";
import { useT } from "@/hooks/use-language";
import { ProductImage } from "@/components/product-image";
import { ProductSaleBadge } from "@/components/product-sale-badge";

export function ProductCard({
  product,
  index,
  comingSoon = false,
  publicDiscountPercent = 0,
}: {
  product: Product;
  index: number;
  comingSoon?: boolean;
  publicDiscountPercent?: number;
}) {
  const t = useT();
  const images = productImages(product);
  const [displaySrc, setDisplaySrc] = useState(images[0] ?? product.image);
  const hoverSrcRef = useRef<string | null>(null);
  const salePrice = discountedPrice(
    discountedPrice(product.price, product.discount_percent),
    publicDiscountPercent,
  );
  const basePrice = Number(product.price) || 0;
  const hasSale = salePrice < basePrice;
  const saleDiscountPercent = hasSale
    ? Math.round(((basePrice - salePrice) / basePrice) * 100)
    : 0;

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

  const inner = (
    <>
      <div
        className="relative aspect-[3/4] overflow-hidden bg-card sm:aspect-[4/5]"
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
      >
        <ProductImage
          src={displaySrc}
          alt={t("product.imageAlt").replace("{name}", product.name)}
          loading={index === 0 ? "eager" : "lazy"}
          fetchPriority={index === 0 ? "high" : "auto"}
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
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ember" />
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
      <div className="mt-4 flex items-start justify-between gap-3 sm:gap-4">
        <div>
          <h3 className={`font-display text-lg sm:text-xl ${comingSoon ? "text-muted-foreground" : ""}`}>
            {comingSoon ? "—" : product.name}
          </h3>
          <p className="mt-1 text-xs uppercase tracking-[0.2em] text-muted-foreground">
            {comingSoon ? (
              t("drop.comingSoon")
            ) : (
              <span className="normal-case">{formatCategoryLabel(product.label)}</span>
            )}
          </p>
        </div>
        <p className={`flex flex-wrap items-baseline gap-2 font-display text-base transition-colors sm:text-lg ${
          comingSoon ? "text-muted-foreground/50" : "text-muted-foreground group-hover:text-foreground"
        }`}>
          {comingSoon ? "—" : hasSale ? (
            <>
              <span className="text-xs line-through">{formatTND(product.price)}</span>
              <span className="ember-text">{formatTND(salePrice)}</span>
            </>
          ) : formatTND(product.price)}
        </p>
      </div>
    </>
  );

  if (comingSoon) {
    return (
      <div
        aria-disabled="true"
        className="block cursor-not-allowed select-none opacity-90 animate-fade-up"
        style={{ animationDelay: `${index * 80}ms` }}
      >
        {inner}
      </div>
    );
  }

  return (
    <Link
      to="/product/$slug"
      params={{ slug: product.slug }}
      className="group block animate-fade-up"
      style={{ animationDelay: `${index * 80}ms` }}
    >
      {inner}
    </Link>
  );
}
