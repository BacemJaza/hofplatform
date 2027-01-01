import { createFileRoute, Link, redirect, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { formatTND, parsePrice } from "@/lib/price";
import { useT } from "@/hooks/use-language";
import { placePreOrder } from "@/lib/pre-orders.functions.server";
import { getActiveProducts } from "@/lib/products.server";
import { ProductsLoading } from "@/components/products-loading";
import { canPreOrder, discountedPrice, formatCategoryLabel, type Product } from "@/lib/products";

export const Route = createFileRoute("/pre-order")({
  validateSearch: (search: Record<string, unknown>) => ({
    slug: typeof search.slug === "string" ? search.slug : "",
  }),
  beforeLoad: ({ search }) => {
    if (search.slug) {
      throw redirect({ to: "/product/$slug", params: { slug: search.slug } });
    }
    throw redirect({ to: "/drops" });
  },
  head: () => ({
    meta: [
      { title: "Pre-order — HOUSE OF FLAGS" },
      {
        name: "description",
        content:
          "Add unavailable HOUSE OF FLAGS designs to your cart as pre-orders and continue through checkout.",
      },
    ],
  }),
  component: PreOrderPage,
});

function PreOrderPage() {
  const { slug } = useSearch({ from: "/pre-order" });
  const navigate = useNavigate();
  const t = useT();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [preOrderRef, setPreOrderRef] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    slug ? { [slug]: 1 } : {},
  );
  const [supportQuantities, setSupportQuantities] = useState<Record<string, number>>({});
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    city: "",
    address: "",
    notes: "",
  });

  useEffect(() => {
    setQuantities(slug ? { [slug]: 1 } : {});
    setSupportQuantities({});
  }, [slug]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    getActiveProducts()
      .then((data) => {
        if (!active) return;
        setProducts(data);
        setHasError(false);
      })
      .catch((err) => {
        console.error("Pre-order product load failed:", err);
        if (active) setHasError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const preorderProducts = useMemo(() => products.filter(canPreOrder), [products]);
  const selectedProducts = preorderProducts.filter((product) => quantities[product.slug] > 0);
  const subtotal = selectedProducts.reduce((total, product) => {
    const qty = quantities[product.slug] ?? 0;
    const supportQty = supportQuantities[product.slug] ?? 0;
    return (
      total +
      discountedPrice(product.price, product.discount_percent) * qty +
      (product.support.enabled ? parsePrice(product.support.price) * supportQty : 0)
    );
  }, 0);
  const hasInvalidSlug =
    Boolean(slug) && !preorderProducts.some((product) => product.slug === slug);

  const updateQuantity = (product: Product, nextQuantity: number) => {
    const quantity = Math.max(1, Math.min(20, nextQuantity));
    const previousQuantity = quantities[product.slug] ?? 0;
    const previousSupportQuantity = supportQuantities[product.slug] ?? 0;
    setQuantities((current) => ({ ...current, [product.slug]: quantity }));
    setSupportQuantities((current) => ({
      ...current,
      [product.slug]:
        previousSupportQuantity === previousQuantity
          ? quantity
          : Math.min(current[product.slug] ?? 0, quantity),
    }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || selectedProducts.length === 0) return;
    setSubmitting(true);

    try {
      const result = await placePreOrder({
        data: {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          city: form.city.trim(),
          address: form.address.trim(),
          notes: form.notes.trim(),
          items: selectedProducts.map((product) => ({
            slug: product.slug,
            qty: quantities[product.slug],
            supportQty: supportQuantities[product.slug] ?? 0,
          })),
        },
      });

      if (!result.ok) {
        toast.error(result.error || t("preorder.page.submittingError"));
        return;
      }

      setPreOrderRef(result.preOrderRef);
      setSubmitted(true);
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Pre-order submission failed:", err);
      toast.error(t("preorder.page.submittingError"));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <ProductsLoading />;

  if (hasError || hasInvalidSlug) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-display text-4xl">{t("preorder.page.errorTitle")}</p>
        <p className="text-sm text-muted-foreground">{t("preorder.page.errorBody")}</p>
        <Link
          to="/drops"
          className="mt-2 text-xs uppercase tracking-[0.3em] underline-offset-8 hover:underline"
        >
          {t("common.backToCollection")}
        </Link>
      </div>
    );
  }

  if (submitted) {
    return (
      <article className="pt-32">
        <section className="mx-auto flex max-w-[760px] flex-col items-center px-6 py-24 text-center md:px-10">
          <p className="text-[10px] uppercase tracking-[0.5em] ember-text">
            {t("preorder.page.received")}
          </p>
          <h1 className="mt-8 font-display text-7xl leading-[0.9] md:text-9xl">
            {t("preorder.page.thanks")}
          </h1>
          <p className="mt-10 max-w-md text-base leading-relaxed text-muted-foreground">
            {t("preorder.page.message")}{" "}
            <strong>{selectedProducts.map((product) => product.name).join(", ")}</strong>{" "}
            {t("preorder.page.notified")}
          </p>
          <div className="mt-12 w-full max-w-sm border hairline">
            <div className="flex items-center justify-between px-5 py-4 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
              <span>{t("preorder.page.ref")}</span>
              <span className="font-display text-base text-foreground">{preOrderRef}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate({ to: "/drops" })}
            className="mt-16 border hairline px-10 py-4 text-xs uppercase tracking-[0.4em] transition-colors hover:bg-foreground hover:text-background"
          >
            {t("preorder.page.back")}
          </button>
        </section>
      </article>
    );
  }

  return (
    <article className="pt-24">
      <div className="mx-auto max-w-[1600px] px-6 py-12 md:px-10 md:py-20">
        <div className="mb-12">
          <Link
            to="/drops"
            className="text-xs uppercase tracking-[0.3em] text-muted-foreground hover:text-foreground"
          >
            {t("common.backToCollection")}
          </Link>
          <h1 className="mt-5 font-display text-5xl md:text-6xl">{t("preorder.page.title")}</h1>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
            {t("preorder.page.outOfStock")}
          </p>
        </div>

        {preorderProducts.length === 0 ? (
          <div className="border hairline p-8 text-sm text-muted-foreground">
            {t("preorder.page.noProducts")}
          </div>
        ) : (
          <form onSubmit={onSubmit} className="grid grid-cols-1 gap-12 md:grid-cols-2 md:gap-16">
            <section>
              <h2 className="mb-5 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                {t("preorder.page.selectProducts")}
              </h2>
              <div className="space-y-4">
                {preorderProducts.map((product) => {
                  const quantity = quantities[product.slug] ?? 0;
                  const supportQty = supportQuantities[product.slug] ?? 0;
                  const unitPrice = discountedPrice(product.price, product.discount_percent);
                  const lineTotal =
                    unitPrice * quantity +
                    (product.support.enabled ? parsePrice(product.support.price) * supportQty : 0);
                  const displayedUnitPrice = quantity > 0 ? lineTotal / quantity : unitPrice;

                  return (
                    <fieldset key={product.slug} className="border hairline p-4 sm:p-5">
                      <legend className="sr-only">{product.name}</legend>
                      <label className="flex cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={quantity > 0}
                          onChange={(event) => {
                            if (event.target.checked) {
                              setQuantities((current) => ({ ...current, [product.slug]: 1 }));
                              setSupportQuantities((current) => ({
                                ...current,
                                [product.slug]: product.support.enabled ? 1 : 0,
                              }));
                            } else {
                              setQuantities((current) => {
                                const next = { ...current };
                                delete next[product.slug];
                                return next;
                              });
                              setSupportQuantities((current) => {
                                const next = { ...current };
                                delete next[product.slug];
                                return next;
                              });
                            }
                          }}
                          className="mt-1 accent-foreground"
                        />
                        <span className="flex-1">
                          <span className="block font-display text-xl">{product.name}</span>
                          <span className="mt-1 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                            <span className="normal-case">
                              {formatCategoryLabel(product.label)}
                            </span>{" "}
                            · {formatTND(String(displayedUnitPrice))} {t("checkout.perUnit")}
                          </span>
                        </span>
                      </label>

                      {quantity > 0 && (
                        <div className="mt-5 border-t hairline pt-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-muted-foreground">
                              {t("preorder.page.quantity")}
                            </span>
                            <div className="flex items-center border hairline">
                              <button
                                type="button"
                                onClick={() => updateQuantity(product, quantity - 1)}
                                disabled={quantity <= 1}
                                className="px-3 py-2 text-sm disabled:opacity-40"
                                aria-label={t("cart.decrease")}
                              >
                                −
                              </button>
                              <span className="min-w-10 text-center font-display">{quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateQuantity(product, quantity + 1)}
                                disabled={quantity >= 20}
                                className="px-3 py-2 text-sm disabled:opacity-40"
                                aria-label={t("cart.increase")}
                              >
                                +
                              </button>
                            </div>
                          </div>

                          {product.support.enabled && (
                            <div className="mt-4 space-y-3">
                              <label className="flex items-center gap-2 text-xs">
                                <input
                                  type="checkbox"
                                  checked={supportQty > 0}
                                  onChange={(event) =>
                                    setSupportQuantities((current) => ({
                                      ...current,
                                      [product.slug]: event.target.checked ? quantity : 0,
                                    }))
                                  }
                                  className="accent-foreground"
                                />
                                <span>
                                  {t("support.with")} — {product.support.name}
                                  {parsePrice(product.support.price) > 0
                                    ? ` (+${formatTND(product.support.price)})`
                                    : ""}
                                </span>
                              </label>
                              {supportQty > 0 && (
                                <label className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                                  <span>{t("support.quantity")}</span>
                                  <input
                                    type="number"
                                    min="1"
                                    max={quantity}
                                    value={supportQty}
                                    onChange={(event) =>
                                      setSupportQuantities((current) => ({
                                        ...current,
                                        [product.slug]: Math.max(
                                          1,
                                          Math.min(quantity, Number(event.target.value) || 1),
                                        ),
                                      }))
                                    }
                                    className="w-20 border hairline bg-transparent px-2 py-1 text-center text-foreground"
                                  />
                                </label>
                              )}
                            </div>
                          )}

                          <p className="mt-4 text-right font-display text-lg">
                            {formatTND(String(lineTotal))}
                          </p>
                        </div>
                      )}
                    </fieldset>
                  );
                })}
              </div>
              <div className="mt-6 flex items-baseline justify-between border-t hairline pt-5">
                <span className="font-display text-lg">{t("preorder.page.totalExclShipping")}</span>
                <span className="font-display text-2xl">{formatTND(String(subtotal))}</span>
              </div>
            </section>

            <section className="space-y-6">
              <fieldset className="space-y-3">
                <legend className="mb-3 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                  {t("preorder.page.contact")}
                </legend>
                {(["name", "email", "phone", "city", "address"] as const).map((field) => (
                  <div key={field}>
                    <label
                      className="mb-1 block text-xs text-muted-foreground"
                      htmlFor={`preorder-${field}`}
                    >
                      {t(`preorder.page.${field}`)}
                    </label>
                    <input
                      id={`preorder-${field}`}
                      type={field === "email" ? "email" : field === "phone" ? "tel" : "text"}
                      value={form[field]}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, [field]: event.target.value }))
                      }
                      placeholder={t(`preorder.page.${field}Placeholder`)}
                      required
                      className="w-full border hairline bg-background px-4 py-2 text-sm placeholder-muted-foreground outline-none"
                    />
                  </div>
                ))}
                <div>
                  <label
                    className="mb-1 block text-xs text-muted-foreground"
                    htmlFor="preorder-notes"
                  >
                    {t("preorder.page.notes")}
                  </label>
                  <textarea
                    id="preorder-notes"
                    value={form.notes}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, notes: event.target.value }))
                    }
                    placeholder={t("preorder.page.notesPlaceholder")}
                    className="w-full border hairline bg-background px-4 py-2 text-sm placeholder-muted-foreground outline-none"
                    rows={3}
                  />
                </div>
              </fieldset>

              <button
                type="submit"
                disabled={submitting || selectedProducts.length === 0}
                className="w-full border hairline py-5 text-xs uppercase tracking-[0.4em] transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? t("preorder.page.confirming") : t("preorder.page.confirm")}
              </button>
              <p className="text-[9px] uppercase tracking-[0.3em] text-muted-foreground">
                {t("preorder.page.note")}
              </p>
            </section>
          </form>
        )}
      </div>
    </article>
  );
}
