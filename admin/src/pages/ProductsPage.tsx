import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import type { Product } from "@/lib/types";
import { formatCategoryLabel, formatDate, formatTnd, toLocalDateTimeInput } from "@/lib/format";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Field,
  PageHeader,
  Spinner,
  Input,
  Textarea,
} from "@/components/ui";
import { PrintPrepareModal } from "@/components/PrintPrepareModal";

type Filter = "all" | "active" | "inactive" | "in-stock" | "out-of-stock" | "available-pre-order";
type BulkAction = "price" | "schedule" | "story";

export function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [printProduct, setPrintProduct] = useState<Product | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<BulkAction | null>(null);
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkSchedule, setBulkSchedule] = useState("");
  const [bulkStory, setBulkStory] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [confirmStoryReplace, setConfirmStoryReplace] = useState(false);
  const [notice, setNotice] = useState("");

  const load = async () => {
    setError("");
    try {
      const { products: data } = await api.products.list();
      setProducts(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load products.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    let result = products;

    if (filter === "active") result = result.filter((p) => p.status === "active");
    else if (filter === "inactive") result = result.filter((p) => p.status === "inactive");
    else if (filter === "in-stock") result = result.filter((p) => p.status === "active" && p.quantity > 0);
    else if (filter === "out-of-stock") result = result.filter((p) => p.status === "active" && p.quantity === 0);
    else if (filter === "available-pre-order") result = result.filter((p) => p.status === "active" && p.quantity === 0);

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.label.toLowerCase().includes(q)
      );
    }

    return result;
  }, [products, filter, search]);

  const selectedProducts = products.filter((product) => selectedIds.includes(product.id));
  const allFilteredSelected = filtered.length > 0 && filtered.every((product) => selectedIds.includes(product.id));

  const toggleProductSelection = (id: string) => {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((selectedId) => selectedId !== id)
      : [...selectedIds, id];
    setSelectedIds(next);
    if (next.length === 0) setBulkAction(null);
    else if (!bulkAction) setBulkAction("price");
  };

  const toggleFilteredSelection = () => {
    const filteredIds = filtered.map((product) => product.id);
    const next = allFilteredSelected
      ? selectedIds.filter((id) => !filteredIds.includes(id))
      : [...new Set([...selectedIds, ...filteredIds])];
    setSelectedIds(next);
    if (next.length === 0) setBulkAction(null);
    else if (!bulkAction) setBulkAction("price");
  };

  const applyBulkAction = async (event: FormEvent) => {
    event.preventDefault();
    if (!bulkAction || selectedIds.length === 0) return;
    if (bulkAction === "story" && !confirmStoryReplace) {
      setConfirmStoryReplace(true);
      return;
    }
    setError("");
    setNotice("");
    setBulkSaving(true);

    try {
      const payload =
        bulkAction === "price"
          ? { action: "price" as const, ids: selectedIds, price_eur: Number(bulkPrice) }
          : bulkAction === "schedule"
            ? {
                action: "schedule" as const,
                ids: selectedIds,
                scheduled_activation_at: new Date(bulkSchedule).toISOString(),
              }
            : { action: "story" as const, ids: selectedIds, story: bulkStory.trim() };

      const { products: updated } = await api.products.bulkUpdate(payload);
      const updatedById = new Map(updated.map((product) => [product.id, product]));
      setProducts((previous) => previous.map((product) => updatedById.get(product.id) ?? product));
      setNotice(`Updated ${updated.length} product${updated.length === 1 ? "" : "s"}.`);
      setSelectedIds([]);
      setBulkAction(null);
      setConfirmStoryReplace(false);
      setBulkPrice("");
      setBulkSchedule("");
      setBulkStory("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update selected products.");
    } finally {
      setBulkSaving(false);
    }
  };

  const setStatus = async (product: Product, status: Product["status"]) => {
    try {
      const { product: updated } = await api.products.setStatus(product.id, status);
      setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update product.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.products.delete(deleteId);
      setProducts((prev) => prev.filter((p) => p.id !== deleteId));
      setDeleteId(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete product.");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Products"
        description="Manage catalog items and availability."
        action={
          <Link to="/products/new">
            <Button>New product</Button>
          </Link>
        }
      />

      {error && <ErrorBanner message={error} />}
      {notice && <p className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</p>}

      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {(["all", "active", "inactive", "in-stock", "out-of-stock", "available-pre-order"] as const).map(
            (f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
                  filter === f
                    ? "bg-accent text-white"
                    : "bg-background text-muted hover:text-foreground"
                }`}
              >
                {f === "in-stock"
                  ? "In Stock"
                  : f === "out-of-stock"
                    ? "Out of Stock"
                    : f === "available-pre-order"
                      ? "Available for Pre-Order"
                      : f}
              </button>
            )
          )}
        </div>
        <Input
          placeholder="Search by name, slug, or label..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
      </div>

      {filtered.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleFilteredSelection}
              aria-label="Select all filtered products"
              className="h-4 w-4 accent-accent"
            />
            Select filtered ({filtered.length})
          </label>
          {selectedIds.length > 0 && (
            <>
              <span className="text-muted">{selectedIds.length} selected</span>
              <Button type="button" variant={bulkAction === "price" ? "primary" : "secondary"} aria-pressed={bulkAction === "price"} onClick={() => { setBulkAction("price"); setConfirmStoryReplace(false); }}>
                Set price
              </Button>
              <Button type="button" variant={bulkAction === "schedule" ? "primary" : "secondary"} aria-pressed={bulkAction === "schedule"} onClick={() => { setBulkAction("schedule"); setConfirmStoryReplace(false); }}>
                Schedule release
              </Button>
              <Button type="button" variant={bulkAction === "story" ? "primary" : "secondary"} aria-pressed={bulkAction === "story"} onClick={() => { setBulkAction("story"); setConfirmStoryReplace(false); }}>
                Replace story
              </Button>
              <Button type="button" variant="ghost" onClick={() => { setSelectedIds([]); setBulkAction(null); }}>
                Clear selection
              </Button>
            </>
          )}
        </div>
      )}

      {bulkAction && selectedIds.length > 0 && (
        <form onSubmit={applyBulkAction} className="mb-5 rounded-lg border border-border bg-card p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">
                {bulkAction === "price" ? "Set base price" : bulkAction === "schedule" ? "Schedule release" : "Replace product stories"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                Preview applies to {selectedProducts.length} selected product{selectedProducts.length === 1 ? "" : "s"}.
              </p>
            </div>
            <Button type="button" variant="ghost" onClick={() => { setBulkAction(null); setConfirmStoryReplace(false); }} disabled={bulkSaving}>
              Close
            </Button>
          </div>

          {bulkAction === "price" && (
            <div className="max-w-sm space-y-3">
              <Field label="New base price (TND)">
                <Input type="number" min="0.01" step="0.01" value={bulkPrice} onChange={(event) => setBulkPrice(event.target.value)} required />
              </Field>
              <p className="text-xs text-muted">This sets the same base price on every selected product. Existing product discounts remain unchanged.</p>
              {bulkPrice && Number(bulkPrice) > 0 && <p className="rounded-md bg-background px-3 py-2 text-sm">Preview: each selected product will have a base price of <strong>{formatTnd(Number(bulkPrice))}</strong>.</p>}
            </div>
          )}

          {bulkAction === "schedule" && (
            <div className="max-w-sm space-y-3">
              <Field label="Publish date and time">
                <Input type="datetime-local" min={toLocalDateTimeInput(new Date(Date.now() + 60_000).toISOString())} value={bulkSchedule} onChange={(event) => setBulkSchedule(event.target.value)} required />
              </Field>
              <p className="text-xs text-muted">Selected products will show as Coming Soon, then automatically become active at the scheduled time.</p>
              {bulkSchedule && <p className="rounded-md bg-background px-3 py-2 text-sm">Preview: all selected products will go live at <strong>{new Date(bulkSchedule).toLocaleString()}</strong>.</p>}
            </div>
          )}

          {bulkAction === "story" && (
            <div className="space-y-3">
              <Field label="Shared product story">
                <Textarea value={bulkStory} onChange={(event) => setBulkStory(event.target.value)} maxLength={5000} rows={6} required placeholder="This will replace the current story on every selected product." />
              </Field>
              <p className="text-xs text-amber-700">This replaces each selected product’s existing story. Individual stories can still be edited from the product’s Edit page.</p>
              {bulkStory.trim() && <div className="rounded-md bg-background p-3"><p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">Story preview</p><p className="whitespace-pre-wrap text-sm">{bulkStory.trim()}</p></div>}
              {confirmStoryReplace && <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">Confirm replacement on {selectedProducts.length} selected product{selectedProducts.length === 1 ? "" : "s"}?</p>}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-xs text-muted">
              Selected: {selectedProducts.slice(0, 3).map((product) => product.name).join(", ")}
              {selectedProducts.length > 3 ? ` and ${selectedProducts.length - 3} more` : ""}
            </p>
            {confirmStoryReplace && (
              <Button type="button" variant="secondary" onClick={() => setConfirmStoryReplace(false)} disabled={bulkSaving}>
                Go back
              </Button>
            )}
            <Button type="submit" disabled={bulkSaving || selectedProducts.length === 0}>
              {bulkSaving
                ? "Applying…"
                : bulkAction === "story" && !confirmStoryReplace
                  ? "Review story replacement"
                  : bulkAction === "story"
                    ? `Replace stories on ${selectedProducts.length} product${selectedProducts.length === 1 ? "" : "s"}`
                    : `Apply to ${selectedProducts.length} product${selectedProducts.length === 1 ? "" : "s"}`}
            </Button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <EmptyState message="No products found." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="border-b border-border bg-background/60 text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="w-10 px-3 py-3" aria-label="Select products" />
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Slug</th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium">Quantity</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Updated</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((product) => (
                <tr key={product.id} className="hover:bg-background/40">
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(product.id)}
                      onChange={() => toggleProductSelection(product.id)}
                      aria-label={`Select ${product.name}`}
                      className="h-4 w-4 accent-accent"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded bg-background">
                        {(product.image_urls?.[0] || product.image_url) ? (
                          <img
                            src={product.image_urls?.[0] || product.image_url}
                            alt=""
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = "none";
                            }}
                          />
                        ) : null}
                      </div>
                      <div>
                        <p className="font-medium">{product.name}</p>
                        <p className="text-xs text-muted">{formatCategoryLabel(product.label)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{product.slug}</td>
                  <td className="px-4 py-3">
                    {product.discount_percent > 0 ? (
                      <div>
                        <span className="mr-2 text-muted line-through">
                          {formatTnd(product.price_eur)}
                        </span>
                        <span className="font-medium">
                          {formatTnd(product.price_eur * (1 - product.discount_percent / 100))}
                        </span>
                        <span className="ml-2 text-xs text-green-700">
                          -{product.discount_percent}%
                        </span>
                      </div>
                    ) : (
                      formatTnd(product.price_eur)
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{product.quantity}</span>
                      {product.quantity === 0 && <Badge tone="danger">Out</Badge>}
                      {product.quantity > 0 && product.quantity <= 5 && <Badge tone="warning">Low</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={
                        product.status === "coming_soon"
                          ? "warning"
                          : product.status === "active"
                            ? product.quantity > 0
                            ? "success"
                            : "warning"
                            : "neutral"
                      }
                    >
                      {product.status === "coming_soon"
                        ? "Coming Soon"
                        : product.status === "active"
                          ? product.quantity > 0
                          ? "In Stock"
                          : "Pre-Order"
                          : "Inactive"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">{formatDate(product.updated_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="ghost"
                        onClick={() => setPrintProduct(product)}
                        disabled={!(product.image_urls?.[0] || product.image_url)}
                      >
                        Prepare for Print
                      </Button>
                      <Button variant="ghost" onClick={() => setStatus(product, "inactive")}>
                        Deactivate
                      </Button>
                      <Button variant="ghost" onClick={() => setStatus(product, "active")}>
                        Activate
                      </Button>
                      <Button variant="ghost" onClick={() => setStatus(product, "coming_soon")}>
                        Coming Soon
                      </Button>
                      <Link to={`/products/${product.id}/edit`}>
                        <Button variant="secondary">Edit</Button>
                      </Link>
                      <Button variant="danger" onClick={() => setDeleteId(product.id)}>
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteId}
        title="Delete product"
        message="This permanently removes the product from the catalog."
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
        loading={deleting}
      />

      <PrintPrepareModal product={printProduct} onClose={() => setPrintProduct(null)} />
    </>
  );
}
