import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/stores/cart-store";
import { formatTND, parsePrice } from "@/lib/price";
import { useT } from "@/hooks/use-language";
import { placeOrder } from "@/lib/orders.functions.server";
import { validatePromoCode } from "@/lib/discounts.functions.server";
import { calculateDiscountAmount } from "@/lib/discounts";
import { getActivePublicDiscount } from "@/lib/discounts.functions.server";
import { getDeliveryFee } from "@/lib/settings.server";
import { getActiveProducts } from "@/lib/products.server";
import { toast } from "sonner";
import { hasMetaMarketingConsent, trackMetaEvent } from "@/lib/meta-pixel";

export const Route = createFileRoute("/checkout")({
  loader: async () => {
    const [deliveryFee, products, publicDiscount] = await Promise.all([
      getDeliveryFee(),
      getActiveProducts(),
      getActivePublicDiscount(),
    ]);
    return { deliveryFee, products, publicDiscount };
  },
  head: () => ({
    meta: [
      { title: "Checkout — HOUSE OF FLAGS" },
      {
        name: "description",
        content:
          "Complete your HOUSE OF FLAGS order. Explore limited-release fabric wall art and review your order details.",
      },
      { property: "og:title", content: "Checkout — HOUSE OF FLAGS" },
      {
        property: "og:description",
        content: "Review your order and submit your details to complete your purchase.",
      },
    ],
  }),
  component: Checkout,
});

function Checkout() {
  const navigate = useNavigate();
  const { deliveryFee, products, publicDiscount } = Route.useLoaderData();
  const { items, subtotal, clear, setWithSupport, setSupportQty, lineUnitPrice, syncCatalog } = useCart();
  const t = useT();
  const [submitted, setSubmitted] = useState(false);
  const [submittedWithPreOrder, setSubmittedWithPreOrder] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orderRef, setOrderRef] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    city: "",
    address: "",
    notes: "",
  });
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountType: "percentage" | "fixed";
    discountValue: number;
    eligibleProductSlugs: string[] | null;
  } | null>(null);
  const [promoMessage, setPromoMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const checkoutTracked = useRef(false);

  useEffect(() => {
    syncCatalog(products);
  }, [products, syncCatalog]);

  useEffect(() => {
    if (checkoutTracked.current || items.length === 0) return;
    checkoutTracked.current = true;
    trackMetaEvent("InitiateCheckout", {
      content_ids: items.map((item) => item.slug),
      content_type: "product",
      num_items: items.reduce((count, item) => count + item.qty, 0),
      value: subtotal(),
      currency: "TND",
    });
  }, [items, subtotal]);

  const itemsSubtotal = subtotal();
  const eligibleProductSlugs = appliedPromo?.eligibleProductSlugs;
  const promoEligibleSubtotal = eligibleProductSlugs
    ? items
        .filter((item) => eligibleProductSlugs.includes(item.slug))
        .reduce((sum, item) => sum + lineUnitPrice(item), 0)
    : itemsSubtotal;
  const discountAmount = appliedPromo
    ? calculateDiscountAmount(
        promoEligibleSubtotal,
        appliedPromo.discountType,
        appliedPromo.discountValue,
      )
    : publicDiscount
      ? calculateDiscountAmount(itemsSubtotal, "percentage", publicDiscount.discountValue)
      : 0;
  const discountedSubtotal = itemsSubtotal - discountAmount;
  const orderTotal = discountedSubtotal + deliveryFee;

  const applyPromoCode = async () => {
    const code = promoInput.trim();
    if (!code) {
      setPromoMessage({ type: "error", text: t("checkout.enterPromo") });
      return;
    }

    setPromoLoading(true);
    setPromoMessage(null);

    try {
      const result = await validatePromoCode({
        data: { code, productSlugs: items.map((item) => item.slug) },
      });
      if (!result.ok) {
        setAppliedPromo(null);
        setPromoMessage({ type: "error", text: result.error });
        return;
      }

      setAppliedPromo({
        code: result.code,
        discountType: result.discountType,
        discountValue: result.discountValue,
        eligibleProductSlugs: result.eligibleProductSlugs,
      });
      setPromoInput(result.code);
      setPromoMessage({ type: "success", text: t("checkout.promoApplied") });
    } catch {
      setPromoMessage({ type: "error", text: t("checkout.promoInvalid") });
    } finally {
      setPromoLoading(false);
    }
  };

  const removePromoCode = () => {
    setAppliedPromo(null);
    setPromoInput("");
    setPromoMessage(null);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const overAvailableItems = items.filter((item) => {
      const product = products.find((p) => p.slug === item.slug);
      return product != null && product.quantity > 0 && item.qty > product.quantity;
    });

    if (overAvailableItems.length > 0) {
      toast.error(t("checkout.exceedsAvailable"));
      return;
    }

    setSubmitting(true);

    try {
      const metaMarketingConsent = hasMetaMarketingConsent();
      const result = await placeOrder({
        data: {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          city: form.city.trim(),
          address: form.address.trim(),
          notes: form.notes.trim(),
          items: items.map((i) => ({
            slug: i.slug,
            qty: i.qty,
            supportQty: i.withSupport ? i.supportQty : 0,
          })),
          promoCode: appliedPromo?.code ?? "",
          metaMarketingConsent,
        },
      });

      if (!result.ok) {
        toast.error(result.error || t("checkout.orderError"));
        setSubmitting(false);
        return;
      }

      setOrderRef(result.orderRef);
      setSubmittedWithPreOrder(result.hasPreOrderItems);
      setSubmitted(true);
      trackMetaEvent(
        "Purchase",
        {
          content_ids: items.map((item) => item.slug),
          content_type: "product",
          contents: items.map((item) => ({ id: item.slug, quantity: item.qty })),
          num_items: items.reduce((count, item) => count + item.qty, 0),
          value: result.total,
          currency: "TND",
        },
        result.purchaseEventId,
      );
      clear();
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Order submission failed:", err);
      toast.error(t("checkout.orderError"));
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <article className="pt-24 md:pt-32">
        <section className="mx-auto flex max-w-[760px] flex-col items-center px-4 py-12 text-center sm:px-6 sm:py-16 md:px-10 md:py-24">
          <p className="text-[9px] uppercase tracking-[0.25em] ember-text sm:text-[10px] sm:tracking-[0.5em]">
            {t("checkout.received")}
          </p>
          <h1 className="mt-5 font-display text-5xl leading-[0.9] sm:mt-8 sm:text-7xl md:text-9xl">
            {t("checkout.inA")}
            <br />
            {t("checkout.inB")}
          </h1>
          <p className="mt-6 max-w-md text-sm leading-relaxed text-muted-foreground sm:mt-10 sm:text-base">
            {t("checkout.confirm")}
          </p>
          {submittedWithPreOrder && (
            <p className="mt-4 max-w-md text-sm leading-relaxed ember-text sm:mt-5">
              {t("checkout.preOrderNotice")}
            </p>
          )}
          <p className="mt-6 font-display text-xl text-foreground sm:mt-8 sm:text-2xl">
            {t("checkout.yezzi")}
          </p>

          <div className="mt-8 w-full max-w-sm border hairline sm:mt-12">
            <div className="flex flex-col items-start gap-1 px-4 py-3 text-left text-[9px] uppercase tracking-[0.2em] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-4 sm:text-[10px] sm:tracking-[0.3em]">
              <span>{t("checkout.ref")}</span>
              <span className="min-w-0 break-all font-display text-sm text-foreground sm:text-base">
                {orderRef}
              </span>
            </div>
          </div>

          <div className="mt-10 flex w-full flex-col items-center gap-4 sm:mt-16 sm:gap-6">
            <p className="text-[9px] uppercase tracking-[0.25em] text-muted-foreground sm:text-[10px] sm:tracking-[0.4em]">
              {t("checkout.yezzi")}
            </p>
            <button
              type="button"
              onClick={() => navigate({ to: "/drops" })}
              className="min-h-11 w-full max-w-sm border hairline px-6 py-3 text-[10px] uppercase tracking-[0.2em] transition-colors hover:bg-foreground hover:text-background sm:w-auto sm:px-10 sm:py-4 sm:text-xs sm:tracking-[0.4em]"
            >
              {t("checkout.back")}
            </button>
          </div>
        </section>
      </article>
    );
  }

  if (items.length === 0) {
    return (
      <article className="pt-32">
        <section className="mx-auto flex max-w-[760px] flex-col items-center px-6 py-24 text-center md:px-10">
          <p className="text-[10px] uppercase tracking-[0.5em] text-muted-foreground">
            {t("checkout.tag")}
          </p>
          <h1 className="mt-8 font-display text-6xl md:text-8xl">{t("checkout.emptyTitle")}</h1>
          <p className="mt-8 max-w-sm text-sm text-muted-foreground">
            {t("checkout.emptyText")}
          </p>
          <Link
            to="/drops"
            className="mt-10 inline-flex min-h-14 items-center justify-center bg-[var(--cta-bg)] px-8 py-4 text-xs font-semibold uppercase tracking-[0.18em] text-background shadow-md shadow-foreground/10 transition-[transform,filter,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:brightness-105 hover:shadow-lg active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {t("hero.cta")}
          </Link>
        </section>
      </article>
    );
  }

  return (
    <article className="pt-24 md:pt-28">
      <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:gap-16 lg:px-10 lg:py-24">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.5em] text-muted-foreground">
            {t("checkout.tag")}
          </p>
          <h1 className="mt-4 font-display text-5xl leading-[0.95] sm:mt-6 sm:text-6xl md:text-7xl">
            {t("checkout.title")}
          </h1>
          <p className="mt-4 max-w-md text-sm text-muted-foreground sm:mt-6">
            {t("checkout.intro")}
          </p>
          {items.some((item) => item.isPreOrder) && (
            <p className="mt-3 max-w-md border-l-2 border-accent pl-4 text-sm leading-relaxed ember-text sm:mt-4">
              {t("checkout.preOrderNotice")}
            </p>
          )}

          <form onSubmit={onSubmit} className="mt-8 space-y-6 md:mt-12 md:space-y-8">
            <Field
              label={t("checkout.name")}
              required
              autoComplete="name"
              value={form.name}
              onChange={(v) => setForm({ ...form, name: v })}
            />
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
              <Field
                label={t("checkout.email")}
                type="email"
                required
                autoComplete="email"
                value={form.email}
                onChange={(v) => setForm({ ...form, email: v })}
              />
              <Field
                label={t("checkout.phone")}
                type="tel"
                required
                autoComplete="tel"
                value={form.phone}
                onChange={(v) => setForm({ ...form, phone: v })}
              />
            </div>
            <Field
              label={t("checkout.city")}
              required
              autoComplete="address-level2"
              value={form.city}
              onChange={(v) => setForm({ ...form, city: v })}
            />
            <Field
              label={t("checkout.address")}
              required
              autoComplete="street-address"
              value={form.address}
              onChange={(v) => setForm({ ...form, address: v })}
            />
            <Field
              label={t("checkout.notes")}
              value={form.notes}
              onChange={(v) => setForm({ ...form, notes: v })}
            />

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex min-h-14 w-full items-center justify-center bg-[var(--cta-bg)] px-4 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-background shadow-md shadow-foreground/10 transition-[transform,filter,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:brightness-105 hover:shadow-lg active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 sm:py-5 sm:text-sm md:mt-4"
            >
              {submitting
                ? t("checkout.orderSending")
                : `${t("checkout.place")} — ${formatTND(orderTotal)}`}
            </button>
          </form>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-28 lg:self-start">
          <div className="border hairline">
            <div className="border-b hairline px-4 py-4 sm:px-6 sm:py-5">
              <p className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">
                {t("checkout.bag")}
              </p>
            </div>
            <ul className="divide-y hairline">
              {items.map((it) => {
                const catalog = products.find((p) => p.slug === it.slug);
                const supportEnabled = catalog?.support.enabled ?? it.supportEnabled;
                const supportName = catalog?.support.name ?? it.supportName;
                const supportPrice = catalog?.support.price ?? it.supportPrice;

                return (
                  <li key={it.slug} className="space-y-4 px-4 py-4 sm:px-6 sm:py-5">
                    <div className="flex min-w-0 gap-3 sm:gap-4">
                      <div className="h-20 w-16 shrink-0 overflow-hidden bg-card">
                        <img src={it.image} alt={it.name} className="h-full w-full object-cover" />
                      </div>
                      <div className="flex min-w-0 flex-1 items-center justify-between gap-2 sm:gap-3">
                        <div className="min-w-0">
                          <p className="break-words font-display text-base sm:text-lg">{it.name}</p>
                          {it.isPreOrder && (
                            <p className="mt-1 text-[9px] uppercase tracking-[0.3em] ember-text">
                              {t("checkout.preOrderItem")}
                            </p>
                          )}
                          <p className="mt-1 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                            {t("checkout.quantityShort")} {it.qty}
                          </p>
                          <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                            {t("preorder.page.supportCount")
                              .replace(
                                "{withSupport}",
                                String(it.withSupport ? it.supportQty : 0),
                              )
                              .replace(
                                "{withoutSupport}",
                                String(it.qty - (it.withSupport ? it.supportQty : 0)),
                              )}
                          </p>
                        </div>
                        <p className="shrink-0 text-right text-xs">{formatTND(lineUnitPrice(it))}</p>
                      </div>
                    </div>

                    {supportEnabled && (
                      <fieldset className="space-y-2 border-t hairline pt-4">
                        <legend className="text-[9px] uppercase tracking-[0.2em] text-muted-foreground sm:text-[10px] sm:tracking-[0.3em]">{t("support.question")}</legend>
                        <label className="flex cursor-pointer items-start gap-2 text-xs leading-5">
                          <input
                            type="checkbox"
                            checked={it.withSupport}
                            onChange={(event) => setWithSupport(it.slug, event.target.checked)}
                            className="mt-1 size-4 shrink-0 accent-foreground"
                          />
                          <span className="min-w-0 break-words">
                            {t("support.with")}
                            {supportName ? ` — ${supportName}` : ""}
                            {parsePrice(supportPrice) > 0
                              ? ` (+${formatTND(supportPrice)} ${t("checkout.perUnit")})`
                              : ""}
                          </span>
                        </label>
                        {it.withSupport && (
                          <label className="flex min-h-11 items-center justify-between gap-3 text-xs">
                            <span>{t("support.quantity")}</span>
                            <input
                              type="number"
                              min="0"
                              max={it.qty}
                              value={it.supportQty}
                              onChange={(event) => setSupportQty(it.slug, Number(event.target.value))}
                              className="min-h-10 w-20 border hairline bg-transparent px-2 py-1 text-center text-base"
                            />
                          </label>
                        )}
                      </fieldset>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="space-y-4 border-t hairline px-4 py-4 sm:px-6 sm:py-5">
              <div>
                <p className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">
                  {t("checkout.promoCode")}
                </p>
                {appliedPromo ? (
                  <div className="mt-3 space-y-2">
                    <div className="flex min-w-0 items-center justify-between gap-3 border hairline px-3 py-2">
                      <div className="min-w-0">
                        <p className="break-all font-mono text-sm">{appliedPromo.code}</p>
                        <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                          {appliedPromo.discountType === "percentage"
                            ? `${appliedPromo.discountValue}% ${
                                appliedPromo.eligibleProductSlugs
                                  ? t("checkout.discountEligible")
                                  : t("checkout.discountAll")
                              }`
                            : `${formatTND(appliedPromo.discountValue)} ${
                                appliedPromo.eligibleProductSlugs
                                  ? t("checkout.discountEligible")
                                  : t("checkout.discountAll")
                              }`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={removePromoCode}
                        className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {t("checkout.remove")}
                      </button>
                    </div>
                    {promoMessage?.type === "success" && (
                      <p className="text-xs text-emerald-600">{promoMessage.text}</p>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 flex min-w-0 gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder={t("checkout.promoPlaceholder")}
                      className="min-w-0 flex-1 border-b hairline bg-transparent py-2 text-base uppercase outline-none transition-colors focus:border-foreground"
                    />
                    <button
                      type="button"
                      onClick={applyPromoCode}
                      disabled={promoLoading}
                      className="min-h-11 shrink-0 border hairline px-3 py-2 text-[9px] uppercase tracking-[0.15em] transition-colors hover:bg-foreground hover:text-background disabled:opacity-50 sm:px-4 sm:text-[10px] sm:tracking-[0.3em]"
                    >
                      {promoLoading ? t("checkout.checking") : t("checkout.apply")}
                    </button>
                  </div>
                )}
                {promoMessage?.type === "error" && (
                  <p className="mt-2 text-xs text-destructive">{promoMessage.text}</p>
                )}
              </div>
            </div>
            <div className="space-y-3 border-t hairline px-4 py-4 text-xs sm:px-6 sm:py-5">
              <Row label={t("checkout.subtotal")} value={formatTND(itemsSubtotal)} />
              {discountAmount > 0 && (
                <>
                  <Row
                    label={`${t("checkout.discount")} (${
                      appliedPromo
                        ? appliedPromo.discountType === "percentage"
                          ? `${appliedPromo.discountValue}%`
                          : formatTND(appliedPromo.discountValue)
                        : `${publicDiscount?.discountValue ?? 0}%`
                    })`}
                    value={`-${formatTND(discountAmount)}`}
                  />
                  <Row label={t("checkout.discountedSubtotal")} value={formatTND(discountedSubtotal)} />
                </>
              )}
              <Row label={t("checkout.delivery")} value={formatTND(deliveryFee)} />
              <div className="mt-4 flex items-baseline justify-between gap-3 border-t hairline pt-4">
                <p className="text-[9px] uppercase tracking-[0.2em] sm:text-[10px] sm:tracking-[0.4em]">{t("checkout.total")}</p>
                <p className="shrink-0 font-display text-2xl sm:text-3xl">{formatTND(orderTotal)}</p>
              </div>
            </div>
          </div>
          <p className="mt-4 text-[9px] uppercase tracking-[0.25em] text-muted-foreground sm:mt-6 sm:text-[10px] sm:tracking-[0.4em]">
            {t("checkout.shippedFrom")}
          </p>
        </aside>
      </div>
    </article>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required,
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <label className="block">
      <span className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">
        {label}
        {required && <span className="ember-text"> *</span>}
      </span>
      <input
        type={type}
        required={required}
        autoComplete={autoComplete}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-3 min-h-11 w-full border-b hairline bg-transparent py-3 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-foreground"
      />
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 text-muted-foreground">
      <span className="min-w-0 text-[9px] uppercase tracking-[0.2em] sm:text-[10px] sm:tracking-[0.4em]">{label}</span>
      <span className="shrink-0">{value}</span>
    </div>
  );
}
