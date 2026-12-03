import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import type {
  CollaborationType,
  CollaboratorCategory,
  CollaboratorPlatform,
  CollaboratorStatus,
  Product,
} from "@/lib/types";
import {
  collaborationTypeLabels,
  collaboratorCategoryLabels,
  collaboratorPlatformLabels,
  collaboratorStatusLabels,
} from "@/lib/collaborators";
import { formatTnd } from "@/lib/format";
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
  full_name: string;
  username: string;
  profile_image_url: string;
  email: string;
  phone: string;
  country: string;
  platform: CollaboratorPlatform;
  profile_url: string;
  category: CollaboratorCategory;
  status: CollaboratorStatus;
  first_contacted_at: string;
  last_contact_at: string;
  next_follow_up_at: string;
  collaboration_type: CollaborationType;
  description: string;
  internal_notes: string;
  deliverables: string;
  budget_tnd: string;
  start_date: string;
  end_date: string;
  product_ids: string[];
};

const empty: FormState = {
  full_name: "",
  username: "",
  profile_image_url: "",
  email: "",
  phone: "",
  country: "",
  platform: "instagram",
  profile_url: "",
  category: "influencer",
  status: "to_contact",
  first_contacted_at: "",
  last_contact_at: "",
  next_follow_up_at: "",
  collaboration_type: "other",
  description: "",
  internal_notes: "",
  deliverables: "",
  budget_tnd: "",
  start_date: "",
  end_date: "",
  product_ids: [],
};

export function CollaboratorFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(empty);
  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [productResponse, collaboratorResponse] = await Promise.all([
          api.products.list(),
          id ? api.collaborators.get(id) : Promise.resolve(null),
        ]);
        setProducts(productResponse.products);

        if (collaboratorResponse) {
          const collaborator = collaboratorResponse.collaborator;
          setForm({
            full_name: collaborator.full_name,
            username: collaborator.username ?? "",
            profile_image_url: collaborator.profile_image_url ?? "",
            email: collaborator.email ?? "",
            phone: collaborator.phone ?? "",
            country: collaborator.country ?? "",
            platform: collaborator.platform,
            profile_url: collaborator.profile_url ?? "",
            category: collaborator.category,
            status: collaborator.status,
            first_contacted_at: collaborator.first_contacted_at ?? "",
            last_contact_at: collaborator.last_contact_at ?? "",
            next_follow_up_at: collaborator.next_follow_up_at ?? "",
            collaboration_type: collaborator.collaboration_type,
            description: collaborator.description ?? "",
            internal_notes: collaborator.internal_notes ?? "",
            deliverables: collaborator.deliverables.join("\n"),
            budget_tnd: collaborator.budget_tnd == null ? "" : String(collaborator.budget_tnd),
            start_date: collaborator.start_date ?? "",
            end_date: collaborator.end_date ?? "",
            product_ids: collaboratorResponse.products.map((link) => link.product_id),
          });
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load collaborator.");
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
        ? form.product_ids.filter((currentId) => currentId !== productId)
        : [...form.product_ids, productId],
    );
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSaving(true);

    const payload = {
      full_name: form.full_name.trim(),
      username: form.username.trim() || null,
      profile_image_url: form.profile_image_url.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      country: form.country.trim() || null,
      platform: form.platform,
      profile_url: form.profile_url.trim() || null,
      category: form.category,
      status: form.status,
      first_contacted_at: form.first_contacted_at || null,
      last_contact_at: form.last_contact_at || null,
      next_follow_up_at: form.next_follow_up_at || null,
      collaboration_type: form.collaboration_type,
      description: form.description.trim() || null,
      internal_notes: form.internal_notes.trim() || null,
      deliverables: form.deliverables
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean),
      budget_tnd: form.budget_tnd ? Number(form.budget_tnd) : null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      product_ids: form.product_ids,
    };

    try {
      if (id) {
        await api.collaborators.update(id, payload);
        navigate(`/collaborators/${id}`);
      } else {
        const { collaborator } = await api.collaborators.create(payload);
        navigate(`/collaborators/${collaborator.id}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save collaborator.");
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
        title={isEdit ? "Edit collaborator" : "New collaborator"}
        description="Keep contact details and collaboration terms in one place."
      />
      {error && <ErrorBanner message={error} />}

      <Card className="max-w-5xl">
        <form onSubmit={onSubmit} className="space-y-7">
          <section className="space-y-4">
            <h2 className="text-sm font-semibold">Contact information</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Full name">
                <Input
                  value={form.full_name}
                  onChange={(e) => set("full_name", e.target.value)}
                  required
                  maxLength={160}
                />
              </Field>
              <Field label="Username / social handle">
                <Input
                  value={form.username}
                  onChange={(e) => set("username", e.target.value)}
                  maxLength={100}
                />
              </Field>
              <Field label="Email">
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  maxLength={255}
                />
              </Field>
              <Field label="Phone">
                <Input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  maxLength={40}
                />
              </Field>
              <Field label="Country / location">
                <Input
                  value={form.country}
                  onChange={(e) => set("country", e.target.value)}
                  maxLength={100}
                />
              </Field>
              <Field label="Social media platform">
                <Select
                  value={form.platform}
                  onChange={(e) => set("platform", e.target.value as CollaboratorPlatform)}
                >
                  {Object.entries(collaboratorPlatformLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Profile URL">
                <Input
                  type="url"
                  value={form.profile_url}
                  onChange={(e) => set("profile_url", e.target.value)}
                  maxLength={500}
                />
              </Field>
              <Field label="Profile picture URL">
                <Input
                  type="url"
                  value={form.profile_image_url}
                  onChange={(e) => set("profile_image_url", e.target.value)}
                  maxLength={500}
                />
              </Field>
              <Field label="Collaborator category">
                <Select
                  value={form.category}
                  onChange={(e) => set("category", e.target.value as CollaboratorCategory)}
                >
                  {Object.entries(collaboratorCategoryLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Status">
                <Select
                  value={form.status}
                  onChange={(e) => set("status", e.target.value as CollaboratorStatus)}
                >
                  {Object.entries(collaboratorStatusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold">Collaboration</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Collaboration type">
                <Select
                  value={form.collaboration_type}
                  onChange={(e) => set("collaboration_type", e.target.value as CollaborationType)}
                >
                  {Object.entries(collaborationTypeLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Budget (TND)">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.budget_tnd}
                  onChange={(e) => set("budget_tnd", e.target.value)}
                />
              </Field>
              <Field label="First contacted">
                <Input
                  type="date"
                  value={form.first_contacted_at}
                  onChange={(e) => set("first_contacted_at", e.target.value)}
                />
              </Field>
              <Field label="Last contact">
                <Input
                  type="date"
                  value={form.last_contact_at}
                  onChange={(e) => set("last_contact_at", e.target.value)}
                />
              </Field>
              <Field label="Next follow-up">
                <Input
                  type="date"
                  value={form.next_follow_up_at}
                  onChange={(e) => set("next_follow_up_at", e.target.value)}
                />
              </Field>
              <Field label="Start date">
                <Input
                  type="date"
                  value={form.start_date}
                  onChange={(e) => set("start_date", e.target.value)}
                />
              </Field>
              <Field label="End date">
                <Input
                  type="date"
                  value={form.end_date}
                  onChange={(e) => set("end_date", e.target.value)}
                />
              </Field>
            </div>
            <Field label="Description / objectives">
              <Textarea
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                maxLength={5000}
              />
            </Field>
            <Field label="Agreed deliverables (one per line)">
              <Textarea
                value={form.deliverables}
                onChange={(e) => set("deliverables", e.target.value)}
                placeholder={"3 Instagram stories\n1 short-form video"}
              />
            </Field>
            <Field label="Internal notes">
              <Textarea
                value={form.internal_notes}
                onChange={(e) => set("internal_notes", e.target.value)}
                maxLength={10000}
              />
            </Field>
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Associated products</h2>
            <Input
              placeholder="Search products..."
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              aria-label="Search products"
            />
            <div className="grid gap-2 sm:grid-cols-2">
              {visibleProducts.map((product) => (
                <label
                  key={product.id}
                  className="flex cursor-pointer items-center gap-3 rounded-md border border-border p-3"
                >
                  <input
                    type="checkbox"
                    checked={form.product_ids.includes(product.id)}
                    onChange={() => toggleProduct(product.id)}
                  />
                  <img src={product.image_url} alt="" className="h-12 w-12 rounded object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{product.name}</span>
                    <span className="text-xs text-muted">{formatTnd(product.price_eur)}</span>
                  </span>
                </label>
              ))}
              {visibleProducts.length === 0 && (
                <p className="text-sm text-muted">
                  {products.length === 0
                    ? "No products available."
                    : "No products match your search."}
                </p>
              )}
            </div>
          </section>

          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save collaborator"}
            </Button>
            <Link to={id ? `/collaborators/${id}` : "/collaborators"}>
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
