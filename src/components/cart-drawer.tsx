import { Link } from "@tanstack/react-router";
import { useCart } from "@/stores/cart-store";
import { useEffect } from "react";
import { X } from "lucide-react";
import { formatTND, parsePrice } from "@/lib/price";
import { calculateDiscountAmount } from "@/lib/discounts";
import { useT } from "@/hooks/use-language";
import { trackMetaEvent } from "@/lib/meta-pixel";

export function CartDrawer({ publicDiscountPercent = 0 }: { publicDiscountPercent?: number }) {
  const {
    items,
    open,
    setOpen,
    setQty,
    setWithSupport,
    setSupportQty,
    remove,
    total,
    lineUnitPrice,
  } = useCart();
  const t = useT();
  const itemCount = items.reduce((count, item) => count + item.qty, 0);
  const subtotalBeforeCampaign = total();
  const campaignDiscount = calculateDiscountAmount(
    subtotalBeforeCampaign,
    "percentage",
    publicDiscountPercent,
  );
  const subtotalAfterCampaign = subtotalBeforeCampaign - campaignDiscount;

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      {/* Overlay */}
      <div
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-[60] bg-background/70 backdrop-blur-sm transition-opacity duration-500 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden="true"
      />

      {/* Drawer */}
      <aside
        className={`fixed inset-y-0 right-0 z-[70] flex w-full max-w-md flex-col border-l hairline bg-background transition-transform duration-500 ease-out ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        aria-hidden={!open}
        inert={!open}
      >
        <div className="flex items-center justify-between border-b hairline px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-foreground">
              {t("bag.label")}
            </p>
            <span className="inline-flex h-6 min-w-6 items-center justify-center border hairline px-1.5 text-[10px] text-muted-foreground">
              {itemCount}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t("bag.close")}
            title={t("bag.close")}
            className="inline-flex size-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="font-display text-5xl">{t("bag.empty")}</p>
            <p className="max-w-xs text-sm text-muted-foreground">{t("bag.emptyText")}</p>
            <Link
              to="/drops"
              onClick={() => setOpen(false)}
              className="mt-6 border hairline px-6 py-3 text-xs uppercase tracking-[0.3em] transition-colors hover:bg-foreground hover:text-background"
            >
              {t("hero.cta")}
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
              <ul className="space-y-5 sm:space-y-6">
                {items.map((it) => (
                  <li key={it.slug} className="flex min-w-0 gap-3 sm:gap-4">
                    <Link
                      to="/product/$slug"
                      params={{ slug: it.slug }}
                      onClick={() => setOpen(false)}
                      className="block h-24 w-20 shrink-0 overflow-hidden bg-card sm:h-28 sm:w-24"
                    >
                      <img src={it.image} alt={it.name} className="h-full w-full object-cover" />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                      <div>
                        <p className="wrap-break-word font-display text-base sm:text-lg">
                          {it.name}
                        </p>
                        {it.isPreOrder && (
                          <p className="mt-1 text-[9px] uppercase tracking-[0.3em] ember-text">
                            {t("checkout.preOrderItem")}
                          </p>
                        )}
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                          {(it.discount_percent > 0 || publicDiscountPercent > 0) && (
                            <span className="mr-2 line-through">
                              {formatTND(
                                parsePrice(it.price) * it.qty +
                                  (it.withSupport && it.supportEnabled
                                    ? parsePrice(it.supportPrice) * it.supportQty
                                    : 0),
                              )}
                            </span>
                          )}
                          {formatTND(
                            lineUnitPrice(it) -
                              calculateDiscountAmount(
                                lineUnitPrice(it),
                                "percentage",
                                publicDiscountPercent,
                              ),
                          )}
                          {it.qty > 1 && <span>· {it.qty}×</span>}
                        </p>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center border hairline">
                          <button
                            type="button"
                            onClick={() => setQty(it.slug, it.qty - 1)}
                            className="px-3 py-1 text-sm hover:bg-foreground hover:text-background"
                            aria-label={t("cart.decrease")}
                          >
                            −
                          </button>
                          <span className="px-3 text-xs">{it.qty}</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (it.qty >= 20) return;
                              setQty(it.slug, it.qty + 1);
                              trackMetaEvent("AddToCart", {
                                content_ids: [it.slug],
                                content_type: "product",
                                contents: [{ id: it.slug, quantity: 1 }],
                                value: discountedPrice(
                                  discountedPrice(it.price, it.discount_percent),
                                  publicDiscountPercent,
                                ),
                                currency: "TND",
                              });
                            }}
                            className="px-3 py-1 text-sm hover:bg-foreground hover:text-background"
                            aria-label={t("cart.increase")}
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => remove(it.slug)}
                          className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground hover:ember-text"
                        >
                          {t("bag.remove")}
                        </button>
                      </div>
                      {it.supportEnabled && (
                        <div className="space-y-2 border-t hairline pt-2.5 text-xs">
                          <label className="flex min-h-8 items-center gap-2">
                            <input
                              type="checkbox"
                              checked={it.withSupport}
                              onChange={(event) => setWithSupport(it.slug, event.target.checked)}
                              className="accent-foreground"
                            />
                            <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                              <span className="min-w-0 truncate">
                                {it.supportName || t("support.label")}
                              </span>
                              <span className="shrink-0 text-[10px] text-muted-foreground">
                                +{formatTND(it.supportPrice)}
                              </span>
                            </span>
                          </label>
                          {it.withSupport && (
                            <label className="flex min-h-9 items-center justify-between gap-3 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                              <span>{t("support.qtyShort")}</span>
                              <input
                                type="number"
                                min="1"
                                max={it.qty}
                                value={it.supportQty}
                                onChange={(event) =>
                                  setSupportQty(it.slug, Number(event.target.value))
                                }
                                className="w-16 border hairline bg-transparent px-2 py-1 text-center text-xs text-foreground"
                              />
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t hairline px-4 py-4 sm:px-6 sm:py-6">
              <div className="flex items-baseline justify-between">
                <p className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">
                  {t("checkout.subtotal")}
                </p>
                <p className="font-display text-2xl">{formatTND(subtotalAfterCampaign)}</p>
              </div>
              {campaignDiscount > 0 && (
                <div className="flex items-baseline justify-between text-[10px] uppercase tracking-[0.2em] ember-text">
                  <p>
                    {publicDiscountPercent}% {t("campaign.off")}
                  </p>
                  <p>-{formatTND(campaignDiscount)}</p>
                </div>
              )}
              <p className="mt-2 text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
                {t("checkout.deliveryAtCheckout")}
              </p>
              <Link
                to="/checkout"
                onClick={() => setOpen(false)}
                className="mt-5 block min-h-14 w-full bg-[var(--cta-bg)] px-3 py-4 text-center text-xs font-semibold uppercase tracking-[0.16em] text-background shadow-md shadow-foreground/10 transition-[transform,filter,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:brightness-105 hover:shadow-lg active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:mt-6 sm:text-sm"
              >
                {t("bag.checkout")}
              </Link>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
