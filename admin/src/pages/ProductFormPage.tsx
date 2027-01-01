import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import { joinTags, parseTags, toLocalDateTimeInput } from "@/lib/format";
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Textarea,
} from "@/components/ui";

type FormState = {
  slug: string;
  name: string;
  label: string;
  width_cm: string;
  height_cm: string;
  price_eur: string;
  discount_percent: string;
  quantity: string;
  image_urls: string[];
  story: string;
  tags: string;
  is_active: boolean;
  status: "active" | "inactive" | "coming_soon";
  scheduled_activation_at: string;
  support_enabled: boolean;
  support_name: string;
  support_price_eur: string;
};

const empty: FormState = {
  slug: "",
  name: "",
  label: "",
  width_cm: "90",
  height_cm: "140",
  price_eur: "",
  discount_percent: "0",
  quantity: "0",
  image_urls: [""],
  story: "",
  tags: "",
  is_active: false,
  status: "inactive",
  scheduled_activation_at: "",
  support_enabled: true,
  support_name: "1 wood support",
  support_price_eur: "0",
};

function normalizeLoadedUrls(product: {
  image_urls?: string[] | null;
  image_url: string;
}): string[] {
  const fromGallery = (product.image_urls ?? []).map((u) => u.trim()).filter(Boolean);
  if (fromGallery.length > 0) return fromGallery;
  return product.image_url ? [product.image_url] : [""];
}

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState<FormState>(empty);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [uploadingImageIndex, setUploadingImageIndex] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const { product } = await api.products.get(id);
        setForm({
          slug: product.slug,
          name: product.name,
          label: product.label,
          width_cm: String(product.width_cm ?? 90),
          height_cm: String(product.height_cm ?? 140),
          price_eur: String(product.price_eur),
          discount_percent: String(product.discount_percent ?? 0),
          quantity: String(product.quantity),
          image_urls: normalizeLoadedUrls(product),
          story: product.story,
          tags: joinTags(product.tags),
          is_active: product.is_active,
          status: product.status,
          scheduled_activation_at: toLocalDateTimeInput(product.scheduled_activation_at),
          support_enabled: Boolean(product.support_enabled),
          support_name: product.support_name ?? "",
          support_price_eur:
            product.support_price_eur != null ? String(product.support_price_eur) : "0",
        });
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load product.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const setImageUrl = (index: number, value: string) => {
    setForm((prev) => {
      const image_urls = [...prev.image_urls];
      image_urls[index] = value;
      return { ...prev, image_urls };
    });
  };

  const uploadImage = async (index: number, file?: File) => {
    if (!file) return;
    setError("");
    setUploadingImageIndex(index);
    try {
      const { url } = await api.products.uploadImage(file);
      setImageUrl(index, url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to upload image.");
    } finally {
      setUploadingImageIndex(null);
    }
  };

  const addImage = () => setForm((prev) => ({ ...prev, image_urls: [...prev.image_urls, ""] }));

  const removeImage = (index: number) =>
    setForm((prev) => ({
      ...prev,
      image_urls:
        prev.image_urls.length <= 1
          ? prev.image_urls
          : prev.image_urls.filter((_, i) => i !== index),
    }));

  const moveImage = (index: number, direction: -1 | 1) => {
    setForm((prev) => {
      const next = index + direction;
      if (next < 0 || next >= prev.image_urls.length) return prev;
      const image_urls = [...prev.image_urls];
      const tmp = image_urls[index];
      image_urls[index] = image_urls[next];
      image_urls[next] = tmp;
      return { ...prev, image_urls };
    });
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    const image_urls = form.image_urls.map((u) => u.trim()).filter(Boolean);
    if (image_urls.length === 0) {
      setError("Add at least one image URL.");
      return;
    }

    setSaving(true);

    const payload = {
      slug: form.slug.trim(),
      name: form.name.trim(),
      label: form.label.trim(),
      width_cm: Number(form.width_cm),
      height_cm: Number(form.height_cm),
      price_eur: Number(form.price_eur),
      discount_percent: Number(form.discount_percent),
      quantity: Number(form.quantity),
      image_urls,
      story: form.story.trim(),
      tags: parseTags(form.tags),
      is_active: form.is_active,
      status: form.status,
      scheduled_activation_at:
        form.status === "coming_soon" && form.scheduled_activation_at
          ? new Date(form.scheduled_activation_at).toISOString()
          : null,
      support_enabled: form.support_enabled,
      support_name: form.support_enabled ? form.support_name.trim() : null,
      support_price_eur: form.support_enabled ? Number(form.support_price_eur) : null,
    };

    try {
      if (isEdit && id) {
        await api.products.update(id, payload);
      } else {
        await api.products.create(payload);
      }
      navigate("/products");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save product.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <>
      <PageHeader
        title={isEdit ? "Edit product" : "New product"}
        description={isEdit ? "Update catalog details." : "Add a new item to the store."}
      />

      {error && <ErrorBanner message={error} />}

      <Card className="max-w-2xl">
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name">
              <Input value={form.name} onChange={(e) => set("name", e.target.value)} required />
            </Field>
            <Field label="Slug">
              <Input
                value={form.slug}
                onChange={(e) => set("slug", e.target.value.toLowerCase())}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                title="Lowercase kebab-case"
                required
                disabled={isEdit}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Label">
              <Input
                value={form.label}
                onChange={(e) => set("label", e.target.value)}
                className="capitalize"
                required
              />
            </Field>
            <Field label="Price (TND)">
              <Input
                type="number"
                min="1"
                step="1"
                value={form.price_eur}
                onChange={(e) => set("price_eur", e.target.value)}
                required
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Width (cm)">
              <Input
                type="number"
                min="1"
                step="0.1"
                value={form.width_cm}
                onChange={(e) => set("width_cm", e.target.value)}
                required
              />
            </Field>
            <Field label="Height (cm)">
              <Input
                type="number"
                min="1"
                step="0.1"
                value={form.height_cm}
                onChange={(e) => set("height_cm", e.target.value)}
                required
              />
            </Field>
          </div>

          <Field label="Product discount (%)">
            <Input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.discount_percent}
              onChange={(e) => set("discount_percent", e.target.value)}
              required
            />
          </Field>

          <Field label="Stock quantity">
            <Input
              type="number"
              min="0"
              step="1"
              value={form.quantity}
              onChange={(e) => set("quantity", e.target.value)}
              required
            />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                Image gallery
              </p>
              <Button type="button" variant="secondary" onClick={addImage}>
                Add image
              </Button>
            </div>
            <p className="mb-3 text-xs text-muted">
              First image is the cover. Reorder with arrows, paste a URL, or upload an image.
            </p>
            <div className="space-y-3">
              {form.image_urls.map((url, index) => (
                <div
                  key={index}
                  className="flex flex-col gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-start"
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded bg-background">
                    {url.trim() ? (
                      <img
                        src={url.trim()}
                        alt=""
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <Input
                      value={url}
                      onChange={(e) => setImageUrl(index, e.target.value)}
                      placeholder="/product-example.jpg or https://…"
                      required
                    />
                    <Input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      disabled={uploadingImageIndex !== null}
                      aria-label={`Upload ${index === 0 ? "cover" : `image ${index + 1}`}`}
                      onChange={(e) => {
                        void uploadImage(index, e.target.files?.[0]);
                        e.currentTarget.value = "";
                      }}
                    />
                    {uploadingImageIndex === index && (
                      <p className="text-xs text-muted">Uploading image…</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <span className="self-center text-[10px] uppercase tracking-wide text-muted">
                        {index === 0 ? "Cover" : `#${index + 1}`}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => moveImage(index, -1)}
                        disabled={index === 0}
                      >
                        ↑
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => moveImage(index, 1)}
                        disabled={index === form.image_urls.length - 1}
                      >
                        ↓
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => removeImage(index)}
                        disabled={form.image_urls.length <= 1}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Field label="Tags (comma-separated)">
            <Input
              value={form.tags}
              onChange={(e) => set("tags", e.target.value)}
              placeholder="Limited, Drop 001, Fabric Flag"
            />
          </Field>

          <Field label="Story">
            <Textarea value={form.story} onChange={(e) => set("story", e.target.value)} required />
          </Field>

          <div className="space-y-3 rounded-md border border-border p-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.support_enabled}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    support_enabled: e.target.checked,
                    support_name: e.target.checked
                      ? prev.support_name || "1 wood support"
                      : prev.support_name,
                  }))
                }
                className="rounded border-border"
              />
              Support / stand available
            </label>
            {form.support_enabled && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Support option">
                  <Select
                    value={form.support_name}
                    onChange={(e) => set("support_name", e.target.value)}
                    required
                  >
                    {form.support_name &&
                      !["1 wood support", "2 wood supports"].includes(form.support_name) && (
                        <option value={form.support_name}>{form.support_name} (current)</option>
                      )}
                    <option value="1 wood support">1 wood support</option>
                    <option value="2 wood supports">2 wood supports</option>
                  </Select>
                </Field>
                <Field label="Selected support option price (TND)">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={form.support_price_eur}
                    onChange={(e) => set("support_price_eur", e.target.value)}
                    required
                  />
                </Field>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => {
                const is_active = e.target.checked;
                setForm((prev) => ({
                  ...prev,
                  is_active,
                  status: is_active ? "active" : "inactive",
                  scheduled_activation_at: "",
                }));
              }}
              className="rounded border-border"
            />
            Active (available for purchase on storefront)
          </label>

          <Field label="Catalog status">
            <select
              value={form.status}
              onChange={(e) => {
                const status = e.target.value as FormState["status"];
                setForm((prev) => ({
                  ...prev,
                  status,
                  is_active: status !== "inactive",
                  scheduled_activation_at:
                    status === "coming_soon" ? prev.scheduled_activation_at : "",
                }));
              }}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive (hidden)</option>
              <option value="coming_soon">Coming Soon (visible, unavailable)</option>
            </select>
          </Field>

          {form.status === "coming_soon" && (
            <Field label="Activate on">
              <Input
                type="datetime-local"
                value={form.scheduled_activation_at}
                onChange={(e) => set("scheduled_activation_at", e.target.value)}
              />
              <p className="mt-1 text-xs text-muted">
                The product will activate automatically at this local date and time. Activation is
                checked every minute.
              </p>
            </Field>
          )}

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : isEdit ? "Save changes" : "Create product"}
            </Button>
            <Link to="/products">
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
