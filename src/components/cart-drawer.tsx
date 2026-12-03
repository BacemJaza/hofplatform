import { Link } from "@tanstack/react-router";
import { useCart } from "@/stores/cart-store";
import { useEffect } from "react";
import { formatTND } from "@/lib/price";
import { discountedPrice } from "@/lib/products";
import { calculateDiscountAmount } from "@/lib/discounts";
import { useT } from "@/hooks/use-language";

export function CartDrawer({ publicDiscountPercent = 0 }: { publicDiscountPercent?: number }) {
  const { items, open, setOpen, setQty, setWithSupport, setSupportQty, remove, total } = useCart();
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
        <div className="flex items-center justify-between border-b hairline px-6 py-5">
          <p className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">
            {t("bag.label")} — {itemCount} {itemCount === 1 ? t("bag.piece") : t("bag.pieces")}
          </p>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-xs uppercase tracking-[0.3em] text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("bag.close")}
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
            <div className="flex-1 overflow-y-auto px-6 py-6">
              <ul className="space-y-6">
                {items.map((it) => (
                  <li key={it.slug} className="flex gap-4">
                    <Link
                      to="/product/$slug"
                      params={{ slug: it.slug }}
                      onClick={() => setOpen(false)}
                      className="block h-28 w-24 shrink-0 overflow-hidden bg-card"
                    >
                      <img src={it.image} alt={it.name} className="h-full w-full object-cover" />
                    </Link>
                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <p className="font-display text-lg">{it.name}</p>
                        {it.isPreOrder && (
                          <p className="mt-1 text-[9px] uppercase tracking-[0.3em] ember-text">
                            {t("checkout.preOrderItem")}
                          </p>
                        )}
                        <p className="mt-1 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                          {(it.discount_percent > 0 || publicDiscountPercent > 0) && (
                            <span className="mr-2 line-through">{formatTND(it.price)}</span>
                          )}
                          {formatTND(
                            discountedPrice(
                              discountedPrice(it.price, it.discount_percent),
                              publicDiscountPercent,
                            ),
                          )}
                          {it.withSupport && it.supportEnabled && it.supportQty > 0
                            ? ` + ${it.supportName || t("support.label")}: ${formatTND(it.supportPrice)} × ${it.supportQty}`
                            : ""}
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
                            onClick={() => setQty(it.slug, it.qty + 1)}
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
                        <div className="mt-3 space-y-2 text-xs">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={it.withSupport}
                              onChange={(event) => setWithSupport(it.slug, event.target.checked)}
                              className="accent-foreground"
                            />
                            <span>{t("support.with")}</span>
                          </label>
                          {it.withSupport && (
                            <label className="flex items-center justify-between gap-3 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                              <span>{t("support.quantity")}</span>
                              <input
                                type="number"
                                min="0"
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

            <div className="border-t hairline px-6 py-6">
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
              <p className="mt-2 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                {t("checkout.deliveryAtCheckout")}
              </p>
              <Link
                to="/checkout"
                onClick={() => setOpen(false)}
                className="mt-6 block w-full border hairline py-4 text-center text-xs uppercase tracking-[0.4em] transition-colors hover:bg-foreground hover:text-background"
              >
                {t("bag.checkout")}
              </Link>
              <p className="mt-4 text-center text-[10px] uppercase tracking-[0.4em] ember-text">
                {t("bag.noRestocks")}
              </p>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
