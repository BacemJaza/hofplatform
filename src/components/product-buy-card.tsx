import { useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import type { Product } from "@/lib/products";
import {
  canPreOrder,
  formatCategoryLabel,
  discountedPrice,
  pickHoverImage,
  productImages,
} from "@/lib/products";
import { formatTND, parsePrice } from "@/lib/price";
import { calculateDiscountAmount } from "@/lib/discounts";
import { useCart } from "@/stores/cart-store";
import { useT } from "@/hooks/use-language";
import { ProductImage } from "@/components/product-image";
import { ProductSaleBadge } from "@/components/product-sale-badge";
import { trackMetaEvent } from "@/lib/meta-pixel";

/**
 * Landing-page product card with an inline quantity counter and a Buy button
 * that takes the user straight to /checkout. Replaces the click-through
 * `<ProductCard>` on the home grid. Keeps the existing cart store + checkout
 * flow intact — this just sets the cart to {qty} of this product and navigates.
 */
export function ProductBuyCard({
  product,
  publicDiscountPercent = 0,
}: {
  product: Product;
  publicDiscountPercent?: number;
}) {
  const t = useT();
  const navigate = useNavigate();
  const items = useCart((s) => s.items);
  const add = useCart((s) => s.add);
  const setQty = useCart((s) => s.setQty);
  const setSupportQty = useCart((s) => s.setSupportQty);
  const remove = useCart((s) => s.remove);
  const setOpen = useCart((s) => s.setOpen);

  const existing = items.find((i) => i.slug === product.slug);
  const [qty, setLocalQty] = useState<number>(existing?.qty ?? 1);

  const images = productImages(product);
  const [displaySrc, setDisplaySrc] = useState(images[0] ?? product.image);
  const hoverSrcRef = useRef<string | null>(null);

  const onEnter = () => {
    const hover = pickHoverImage(images);
    hoverSrcRef.current = hover;
    if (hover) setDisplaySrc(hover);
  };

  const onLeave = () => {
    hoverSrcRef.current = null;
    setDisplaySrc(images[0] ?? product.image);
  };

  const dec = () => setLocalQty((q) => Math.max(1, q - 1));
  const inc = () => setLocalQty((q) => Math.min(20, q + 1));

  const supportPrice = product.support.enabled ? parsePrice(product.support.price) : 0;
  const saleSubtotal = discountedPrice(product.price, product.discount_percent) + supportPrice;
  const saleUnitPrice =
    saleSubtotal - calculateDiscountAmount(saleSubtotal, "percentage", publicDiscountPercent);
  const lineSubtotal = saleSubtotal * qty;
  const lineTotal =
    lineSubtotal - calculateDiscountAmount(lineSubtotal, "percentage", publicDiscountPercent);
  const basePrice = parsePrice(product.price) + supportPrice;
  const hasSale = saleUnitPrice < basePrice;
  const saleDiscountPercent = hasSale
    ? Math.round(((basePrice - saleUnitPrice) / basePrice) * 100)
    : 0;

  const onBuy = () => {
    // Replace any prior cart state for this slug with the chosen qty.
    if (existing) {
      remove(product.slug);
    }
    add(product, {
      withSupport: product.support.enabled,
      supportQty: product.support.enabled ? 1 : 0,
    });
    setOpen(false); // we don't want the drawer flashing open
    if (qty > 1) {
      setQty(product.slug, qty);
      if (product.support.enabled) setSupportQty(product.slug, qty);
    }
    trackMetaEvent("AddToCart", {
      content_ids: [product.slug],
      content_type: "product",
      contents: [{ id: product.slug, quantity: qty }],
      value: lineTotal,
      currency: "TND",
    });
    navigate({ to: "/checkout" });
  };

  return (
    <article className="mx-auto w-full max-w-[520px] animate-fade-up">
      <Link
        to="/product/$slug"
        params={{ slug: product.slug }}
        className="group block"
        aria-label={`${product.name} — ${t("product.viewDetails")}`}
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
      >
        <div className="relative aspect-[3/4] overflow-hidden bg-card sm:aspect-[4/5]">
          <ProductImage
            src={displaySrc}
            alt={t("product.imageAlt").replace("{name}", product.name)}
            loading="lazy"
            fetchPriority="auto"
            sizes="(min-width: 640px) 520px, 100vw"
            className="h-full w-full object-cover transition-[transform,opacity] duration-700 ease-out group-hover:scale-105"
          />
          <div className="absolute inset-0 from-background/40 via-transparent to-transparent opacity-60 transition-opacity duration-700 group-hover:opacity-30" />
          <div className="absolute left-4 top-4 text-xs uppercase tracking-[0.2em] text-muted-foreground">
            /01
          </div>
          <div className="absolute right-4 top-4 text-xs uppercase tracking-[0.2em] ember-text">
            ● {t("product.limited")}
          </div>
          {hasSale && (
            <div className="absolute bottom-4 left-4">
              <ProductSaleBadge discountPercent={saleDiscountPercent} />
            </div>
          )}
        </div>
      </Link>

      <div className="mt-5 flex min-w-0 items-start justify-between gap-4 sm:mt-6">
        <div className="min-w-0">
          <h3 className="wrap-break-word font-display text-xl sm:text-2xl">{product.name}</h3>
          <p className="mt-1 text-xs uppercase tracking-[0.2em] text-muted-foreground">
            <span className="normal-case">{formatCategoryLabel(product.label)}</span>
          </p>
          {product.support.enabled && (
            <p className="mt-1 text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
              {t("support.with")} — {product.support.name}
            </p>
          )}
        </div>
        <p className="flex shrink-0 flex-wrap items-baseline justify-end gap-2 font-display text-lg sm:text-xl">
          {hasSale ? (
            <>
              <span className="text-xs text-muted-foreground line-through">
                {formatTND(basePrice)}
              </span>
              <span className="text-foreground">{formatTND(saleUnitPrice)}</span>
            </>
          ) : (
            <span className="text-foreground">{formatTND(basePrice)}</span>
          )}
        </p>
      </div>

      {/* Qty + Buy or Pre-Order */}
      <div className="mt-5 flex flex-col gap-3 sm:mt-6 sm:flex-row sm:items-stretch sm:gap-4">
        <div
          className="flex items-center justify-between border hairline sm:justify-start"
          aria-label={t("cart.quantitySelector")}
        >
          <button
            type="button"
            onClick={dec}
            disabled={qty <= 1}
            className="px-4 py-3 text-sm transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={t("cart.decrease")}
          >
            −
          </button>
          <span className="min-w-10 px-2 text-center font-display text-lg">{qty}</span>
          <button
            type="button"
            onClick={inc}
            disabled={qty >= 20}
            className="px-4 py-3 text-sm transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={t("cart.increase")}
          >
            +
          </button>
        </div>

        <button
          type="button"
          onClick={onBuy}
          className="flex min-h-14 flex-1 items-center justify-center bg-[var(--cta-bg)] px-4 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-background shadow-md shadow-foreground/10 transition-[transform,filter,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:brightness-105 hover:shadow-lg active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-8 sm:text-sm"
        >
          {canPreOrder(product) ? t("buy.preOrder") : t("buy.cta")} — {formatTND(lineTotal)}
        </button>
      </div>

      <p className="mt-4 text-xs uppercase tracking-[0.25em] ember-text sm:tracking-[0.3em]">
        {t("cart.noRestock")}
      </p>
    </article>
  );
}
