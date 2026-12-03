import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import { formatTnd, toLocalDateTimeInput } from "@/lib/format";
import type { Collaborator, Product } from "@/lib/types";
import { Button, Card, ErrorBanner, Field, Input, PageHeader, Spinner } from "@/components/ui";

type FormState = {
  code: string;
  discount_type: "percentage" | "fixed";
  discount_value: string;
  scope: "all" | "selected";
  is_public: boolean;
  starts_at: string;
  expires_at: string;
  usage_limit: string;
  max_uses_per_customer: string;
  collaborator_id: string;
  product_ids: string[];
  is_active: boolean;
};

const empty: FormState = {
  code: "",
  discount_type: "percentage",
  discount_value: "",
  scope: "all",
  is_public: false,
  starts_at: "",
  expires_at: "",
  usage_limit: "",
  max_uses_per_customer: "",
  collaborator_id: "",
  product_ids: [],
  is_active: true,
};

export function DiscountFormPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState<FormState>({
    ...empty,
    collaborator_id: searchParams.get("collaboratorId") ?? "",
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [productResponse, collaboratorResponse] = await Promise.all([
          api.products.list(),
          api.collaborators.list(),
        ]);
        setProducts(productResponse.products);
        setCollaborators(collaboratorResponse.collaborators);

        if (id) {
          const { discount } = await api.discounts.get(id);
          setForm({
            code: discount.code,
            discount_type: discount.discount_type,
            discount_value: String(discount.discount_value),
            scope: discount.product_ids.length ? "selected" : "all",
            is_public: discount.is_public,
            starts_at: toLocalDateTimeInput(discount.starts_at),
            expires_at: toLocalDateTimeInput(discount.expires_at),
            usage_limit: discount.usage_limit == null ? "" : String(discount.usage_limit),
            max_uses_per_customer:
              discount.max_uses_per_customer == null ? "" : String(discount.max_uses_per_customer),
            collaborator_id: discount.collaborator_id ?? "",
            product_ids: discount.product_ids,
            is_active: discount.is_active,
          });
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load promo code.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const toggleProduct = (productId: string) => {
    set(
      "product_ids",
      form.product_ids.includes(productId)
        ? form.product_ids.filter((id) => id !== productId)
        : [...form.product_ids, productId],
    );
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);

    const payload = {
      code: form.code.trim().toUpperCase(),
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      is_public: form.is_public,
      starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
      expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
      max_uses_per_customer: form.max_uses_per_customer ? Number(form.max_uses_per_customer) : null,
      collaborator_id: form.collaborator_id || null,
      product_ids: form.scope === "all" ? [] : form.product_ids,
      is_active: form.is_active,
    };

    try {
      if (isEdit && id) {
        await api.discounts.update(id, payload);
      } else {
        await api.discounts.create(payload);
      }
      navigate(form.collaborator_id ? `/collaborators/${form.collaborator_id}` : "/discounts");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save promo code.");
    } finally {
      setSaving(false);
    }
  };

  const visibleProducts = products.filter((product) =>
    `${product.name} ${product.slug}`.toLowerCase().includes(productSearch.trim().toLowerCase()),
  );

  if (loading) return <Spinner />;

  return (
    <>
      <PageHeader
        title={isEdit ? "Edit promo code" : "New promo code"}
        description="Manage discount value, eligibility, limits, and collaborator attribution."
      />

      {error && <ErrorBanner message={error} />}

      <Card className="max-w-3xl">
        <form onSubmit={onSubmit} className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Promo code">
              <Input
                value={form.code}
                onChange={(e) => set("code", e.target.value.toUpperCase())}
                placeholder="SUMMER20"
                required
                maxLength={40}
              />
            </Field>
            <Field label="Discount type">
              <select
                value={form.discount_type}
                onChange={(e) => set("discount_type", e.target.value as FormState["discount_type"])}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm"
                disabled={form.is_public}
              >
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed amount (TND)</option>
              </select>
            </Field>
            <Field
              label={form.discount_type === "percentage" ? "Discount percentage" : "Amount (TND)"}
            >
              <Input
                type="number"
                min="0.01"
                max={form.discount_type === "percentage" ? "100" : undefined}
                step="0.01"
                value={form.discount_value}
                onChange={(e) => set("discount_value", e.target.value)}
                required
              />
            </Field>
            <Field label="Collaborator">
              <select
                value={form.collaborator_id}
                onChange={(e) => set("collaborator_id", e.target.value)}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm"
              >
                <option value="">No collaborator</option>
                {collaborators.map((collaborator) => (
                  <option key={collaborator.id} value={collaborator.id}>
                    {collaborator.full_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Start date & time">
              <Input
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => set("starts_at", e.target.value)}
              />
            </Field>
            <Field label="Expiration date & time">
              <Input
                type="datetime-local"
                value={form.expires_at}
                onChange={(e) => set("expires_at", e.target.value)}
              />
            </Field>
            <Field label="Total usage limit">
              <Input
                type="number"
                min="1"
                step="1"
                value={form.usage_limit}
                onChange={(e) => set("usage_limit", e.target.value)}
                placeholder="Unlimited"
              />
            </Field>
            <Field label="Maximum uses per customer">
              <Input
                type="number"
                min="1"
                step="1"
                value={form.max_uses_per_customer}
                onChange={(e) => set("max_uses_per_customer", e.target.value)}
                placeholder="Unlimited"
              />
            </Field>
          </div>

          <div className="rounded-md border border-border p-4">
            <p className="mb-3 text-sm font-medium">Campaign visibility</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => set("is_public", false)}
                className={`rounded-md border px-3 py-2 text-sm ${
                  !form.is_public
                    ? "border-foreground bg-foreground text-background"
                    : "border-border"
                }`}
              >
                Private code
              </button>
              <button
                type="button"
                onClick={() => {
                  set("is_public", true);
                  set("discount_type", "percentage");
                  set("scope", "all");
                  set("product_ids", []);
                }}
                className={`rounded-md border px-3 py-2 text-sm ${
                  form.is_public
                    ? "border-foreground bg-foreground text-background"
                    : "border-border"
                }`}
              >
                Public campaign
              </button>
            </div>
            <p className="mt-3 text-sm text-muted">
              {form.is_public
                ? "Announced on the homepage and automatically applied to every product."
                : "Customers enter this code privately in the checkout promo field."}
            </p>
          </div>

          <Field label="Applicable products">
            <div className="mb-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  set("scope", "all");
                  set("product_ids", []);
                }}
                className={`rounded-md border px-3 py-2 text-sm ${
                  form.scope === "all"
                    ? "border-foreground bg-foreground text-background"
                    : "border-border"
                }`}
              >
                All products
              </button>
              <button
                type="button"
                disabled={form.is_public}
                onClick={() => {
                  set("scope", "selected");
                  if (form.product_ids.length === 0) {
                    set("product_ids", [products[0]?.id].filter((id): id is string => Boolean(id)));
                  }
                }}
                className={`rounded-md border px-3 py-2 text-sm ${
                  form.scope === "selected"
                    ? "border-foreground bg-foreground text-background"
                    : "border-border"
                }`}
              >
                Selected products
              </button>
            </div>

            {form.scope === "selected" ? (
              <>
                <Input
                  className="mb-2"
                  placeholder="Search products..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  aria-label="Search products"
                />
                <div className="max-h-64 space-y-2 overflow-auto rounded-md border border-border p-3">
                  {visibleProducts.map((product) => (
                    <label key={product.id} className="flex cursor-pointer items-center gap-3 text-sm">
                      <input
                        type="checkbox"
                        checked={form.product_ids.includes(product.id)}
                        onChange={() => toggleProduct(product.id)}
                      />
                      <img src={product.image_url} alt="" className="h-10 w-10 rounded object-cover" />
                      <span className="min-w-0 flex-1 truncate">{product.name}</span>
                      <span className="text-xs text-muted">{formatTnd(product.price_eur)}</span>
                    </label>
                  ))}
                  {visibleProducts.length === 0 && (
                    <p className="text-sm text-muted">
                      {products.length === 0
                        ? "No products are available."
                        : "No products match your search."}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">
                This promo code will apply to every product in the catalog.
              </p>
            )}
          </Field>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => set("is_active", e.target.checked)}
              className="rounded border-border"
            />
            Active
          </label>

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : isEdit ? "Save changes" : "Create promo code"}
            </Button>
            <Link
              to={form.collaborator_id ? `/collaborators/${form.collaborator_id}` : "/discounts"}
            >
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </Link>
          </div>
        </form>
      </Card>
    </>
  );
}
