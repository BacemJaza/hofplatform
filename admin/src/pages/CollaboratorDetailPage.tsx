import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import type { Collaborator, CollaboratorActivity, Product, Discount } from "@/lib/types";
import {
  activityTypeLabels,
  collaborationTypeLabels,
  collaboratorCategoryLabels,
  collaboratorPlatformLabels,
  collaboratorStatusLabels,
} from "@/lib/collaborators";
import { formatDate, formatTnd } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Textarea,
} from "@/components/ui";

type ActivityType = CollaboratorActivity["activity_type"];

function nowForInput() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function statusTone(status: Collaborator["status"]): "neutral" | "success" | "danger" | "warning" {
  if (status === "interested") return "success";
  if (status === "not_interested") return "danger";
  return status === "contacted" ? "warning" : "neutral";
}

export function CollaboratorDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [collaborator, setCollaborator] = useState<Collaborator | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [discounts, setDiscounts] = useState<
    Array<
      Discount & {
        products: Array<{ id: string; name: string; image_url: string; image_urls: string[] }>;
      }
    >
  >([]);
  const [activities, setActivities] = useState<CollaboratorActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingProducts, setSavingProducts] = useState(false);
  const [productMessage, setProductMessage] = useState("");
  const [activityType, setActivityType] = useState<ActivityType>("note");
  const [activityTitle, setActivityTitle] = useState("");
  const [activityDescription, setActivityDescription] = useState("");
  const [occurredAt, setOccurredAt] = useState(nowForInput());
  const [savingActivity, setSavingActivity] = useState(false);
  const [emailSubject, setEmailSubject] = useState("Collaboration update");
  const [emailHeading, setEmailHeading] = useState("A note for you");
  const [emailBody, setEmailBody] = useState("");
  const [emailProductIds, setEmailProductIds] = useState<string[]>([]);
  const [emailPromoCodeIds, setEmailPromoCodeIds] = useState<string[]>([]);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const [profile, catalog] = await Promise.all([
        api.collaborators.get(id),
        api.products.list(),
      ]);
      setCollaborator(profile.collaborator);
      const associatedProductIds = profile.products.map((item) => item.product_id);
      setSelectedProductIds(associatedProductIds);
      setEmailProductIds(associatedProductIds.slice(0, 12));
      setDiscounts(profile.discounts);
      setEmailPromoCodeIds([]);
      setActivities(profile.activities);
      setProducts(catalog.products);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load collaborator.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const saveStatus = async (status: Collaborator["status"]) => {
    if (!collaborator || status === collaborator.status) return;
    try {
      const { collaborator: updated } = await api.collaborators.update(id, { status });
      setCollaborator(updated);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update status.");
    }
  };

  const toggleProduct = (productId: string) => {
    setProductMessage("");
    setSelectedProductIds((current) =>
      current.includes(productId)
        ? current.filter((selected) => selected !== productId)
        : [...current, productId],
    );
  };

  const saveProducts = async () => {
    setSavingProducts(true);
    setError("");
    try {
      await api.collaborators.update(id, { product_ids: selectedProductIds });
      setProductMessage("Product associations saved.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save products.");
    } finally {
      setSavingProducts(false);
    }
  };

  const addActivity = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSavingActivity(true);
    try {
      await api.collaborators.addActivity(id, {
        activity_type: activityType,
        title: activityTitle.trim(),
        description: activityDescription.trim() || null,
        occurred_at: new Date(occurredAt).toISOString(),
      });
      setActivityTitle("");
      setActivityDescription("");
      setOccurredAt(nowForInput());
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to add activity.");
    } finally {
      setSavingActivity(false);
    }
  };

  const sendEmail = async (event: FormEvent) => {
    event.preventDefault();
    if (!collaborator?.email || sendingEmail) return;
    setError("");
    setEmailMessage("");
    setSendingEmail(true);
    try {
      const result = await api.collaborators.sendEmail(id, {
        subject: emailSubject.trim(),
        heading: emailHeading.trim(),
        body: emailBody.trim(),
        productIds: emailProductIds,
        promoCodeIds: emailPromoCodeIds,
      });
      setEmailBody("");
      setEmailMessage(
        result.activityRecorded
          ? "Email sent and recorded in activity history."
          : "Email sent, but it could not be recorded in activity history.",
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to send email.");
    } finally {
      setSendingEmail(false);
    }
  };

  const removeCollaborator = async () => {
    setDeleting(true);
    setError("");
    try {
      await api.collaborators.delete(id);
      navigate("/collaborators", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete collaborator.");
      setDeleting(false);
    }
  };

  const visibleProducts = products.filter((product) =>
    `${product.name} ${product.slug}`.toLowerCase().includes(productSearch.trim().toLowerCase()),
  );

  if (loading) return <Spinner />;
  if (!collaborator) {
    return (
      <>
        <PageHeader title="Collaborator not found" />
        {error && <ErrorBanner message={error} />}
        <Link to="/collaborators">
          <Button variant="secondary">Back to collaborators</Button>
        </Link>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={collaborator.full_name}
        description={[
          collaborator.username,
          collaboratorPlatformLabels[collaborator.platform],
          collaboratorCategoryLabels[collaborator.category],
        ]
          .filter(Boolean)
          .join(" · ")}
        action={
          <div className="flex flex-wrap gap-2">
            <Link to={`/collaborators/${id}/edit`}>
              <Button variant="secondary">Edit</Button>
            </Link>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          </div>
        }
      />
      {error && <ErrorBanner message={error} />}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="space-y-5">
          <Card>
            <div className="flex flex-wrap items-start gap-4">
              {collaborator.profile_image_url ? (
                <img
                  src={collaborator.profile_image_url}
                  alt=""
                  className="h-20 w-20 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-background text-2xl font-semibold">
                  {collaborator.full_name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone(collaborator.status)}>
                    {collaboratorStatusLabels[collaborator.status]}
                  </Badge>
                  <span className="text-sm text-muted">
                    {collaborationTypeLabels[collaborator.collaboration_type]}
                  </span>
                </div>
                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  {collaborator.email && (
                    <a className="break-all hover:underline" href={`mailto:${collaborator.email}`}>
                      {collaborator.email}
                    </a>
                  )}
                  {collaborator.phone && (
                    <a className="hover:underline" href={`tel:${collaborator.phone}`}>
                      {collaborator.phone}
                    </a>
                  )}
                  {collaborator.country && <p>{collaborator.country}</p>}
                  {collaborator.profile_url && (
                    <a
                      href={collaborator.profile_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate hover:underline"
                    >
                      Open social profile
                    </a>
                  )}
                </div>
              </div>
              <div className="w-full sm:w-56">
                <Field label="Update status">
                  <Select
                    value={collaborator.status}
                    onChange={(event) => saveStatus(event.target.value as Collaborator["status"])}
                  >
                    {Object.entries(collaboratorStatusLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-semibold">Collaboration details</h2>
            <div className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted">First contacted</p>
                <p>
                  {collaborator.first_contacted_at
                    ? formatDate(collaborator.first_contacted_at)
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Last contact</p>
                <p>
                  {collaborator.last_contact_at ? formatDate(collaborator.last_contact_at) : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Next follow-up</p>
                <p
                  className={
                    collaborator.next_follow_up_at &&
                    collaborator.next_follow_up_at < new Date().toISOString().slice(0, 10)
                      ? "font-medium text-danger"
                      : ""
                  }
                >
                  {collaborator.next_follow_up_at
                    ? formatDate(collaborator.next_follow_up_at)
                    : "Not scheduled"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Budget</p>
                <p>{collaborator.budget_tnd != null ? `${collaborator.budget_tnd} TND` : "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Dates</p>
                <p>
                  {collaborator.start_date ? formatDate(collaborator.start_date) : "—"} –{" "}
                  {collaborator.end_date ? formatDate(collaborator.end_date) : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Created</p>
                <p>{formatDate(collaborator.created_at)}</p>
              </div>
            </div>
            {collaborator.description && (
              <div className="mt-5 border-t border-border pt-4">
                <p className="mb-1 text-xs text-muted">Objectives</p>
                <p className="whitespace-pre-wrap text-sm">{collaborator.description}</p>
              </div>
            )}
            {collaborator.deliverables.length > 0 && (
              <div className="mt-5 border-t border-border pt-4">
                <p className="mb-2 text-xs text-muted">Agreed deliverables</p>
                <ul className="list-inside list-disc space-y-1 text-sm">
                  {collaborator.deliverables.map((item, index) => (
                    <li key={`${item}-${index}`}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {collaborator.internal_notes && (
              <div className="mt-5 border-t border-border pt-4">
                <p className="mb-1 text-xs text-muted">Internal notes</p>
                <p className="whitespace-pre-wrap text-sm">{collaborator.internal_notes}</p>
              </div>
            )}
          </Card>

          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Associated products</h2>
                <p className="text-xs text-muted">
                  Select existing catalog products; no product records are duplicated.
                </p>
              </div>
              <Button onClick={saveProducts} disabled={savingProducts}>
                {savingProducts ? "Saving…" : "Save products"}
              </Button>
            </div>
            {productMessage && <p className="mb-3 text-sm text-success">{productMessage}</p>}
            <Input
              className="mb-3"
              placeholder="Search products..."
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              aria-label="Search products"
            />
            {products.length === 0 ? (
              <EmptyState message="No catalog products available." />
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {visibleProducts.map((product) => (
                  <label
                    key={product.id}
                    className="flex cursor-pointer items-center gap-3 rounded-md border border-border p-3"
                  >
                    <input
                      type="checkbox"
                      checked={selectedProductIds.includes(product.id)}
                      onChange={() => toggleProduct(product.id)}
                    />
                    <img
                      src={product.image_url}
                      alt=""
                      className="h-11 w-11 rounded object-cover"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{product.name}</span>
                      <span className="text-xs text-muted">{formatTnd(product.price_eur)}</span>
                    </span>
                  </label>
                ))}
                {visibleProducts.length === 0 && (
                  <p className="text-sm text-muted">
                    {products.length === 0
                      ? "No catalog products available."
                      : "No products match your search."}
                  </p>
                )}
              </div>
            )}
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Send email</h2>
            <p className="mb-4 mt-1 text-sm text-muted">
              Uses the House of Flags email design. The recipient address is taken from this
              collaborator's profile.
            </p>
            {!collaborator.email ? (
              <EmptyState message="Add an email address to this collaborator before sending." />
            ) : (
              <form onSubmit={sendEmail} className="space-y-4">
                <p className="text-sm">
                  To: <span className="font-medium">{collaborator.email}</span>
                </p>
                <Field label="Email subject">
                  <Input
                    value={emailSubject}
                    onChange={(event) => setEmailSubject(event.target.value)}
                    maxLength={140}
                    required
                  />
                </Field>
                <Field label="Email heading">
                  <Input
                    value={emailHeading}
                    onChange={(event) => setEmailHeading(event.target.value)}
                    maxLength={160}
                    required
                  />
                </Field>
                <Field label="Message">
                  <Textarea
                    value={emailBody}
                    onChange={(event) => setEmailBody(event.target.value)}
                    maxLength={10000}
                    rows={8}
                    required
                  />
                </Field>
                <Field label="Products to include (optional)">
                  <p className="mb-2 text-xs text-muted">
                    Associated products are preselected. Choose up to 12 products. Selected:{" "}
                    {emailProductIds.length}/12.
                  </p>
                  {products.length === 0 ? (
                    <p className="text-sm text-muted">No catalog products are available.</p>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto rounded-md border border-border p-3">
                      {products.map((product) => (
                        <label
                          key={product.id}
                          className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-background"
                        >
                          <input
                            type="checkbox"
                            checked={emailProductIds.includes(product.id)}
                            disabled={
                              !emailProductIds.includes(product.id) && emailProductIds.length >= 12
                            }
                            onChange={() =>
                              setEmailProductIds((current) =>
                                current.includes(product.id)
                                  ? current.filter((productId) => productId !== product.id)
                                  : [...current, product.id],
                              )
                            }
                          />
                          <img
                            src={product.image_url}
                            alt=""
                            className="h-12 w-12 rounded object-cover"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">
                              {product.name}
                            </span>
                            <span className="text-xs text-muted">
                              {formatTnd(product.price_eur)}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-xs text-muted">
                    Selected products appear as image cards in the email.
                  </p>
                </Field>
                <Field label="Assigned promo codes to include (optional)">
                  <p className="mb-2 text-xs text-muted">
                    Choose up to 12 assigned codes. Selected: {emailPromoCodeIds.length}/12.
                  </p>
                  {discounts.length === 0 ? (
                    <p className="text-sm text-muted">
                      No promo codes are assigned to this collaborator.
                    </p>
                  ) : (
                    <div className="space-y-2 rounded-md border border-border p-3">
                      {discounts.map((discount) => (
                        <label
                          key={discount.id}
                          className="flex cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-background"
                        >
                          <input
                            type="checkbox"
                            checked={emailPromoCodeIds.includes(discount.id)}
                            disabled={
                              !emailPromoCodeIds.includes(discount.id) &&
                              emailPromoCodeIds.length >= 12
                            }
                            onChange={() =>
                              setEmailPromoCodeIds((current) =>
                                current.includes(discount.id)
                                  ? current.filter((promoCodeId) => promoCodeId !== discount.id)
                                  : [...current, discount.id],
                              )
                            }
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block font-mono text-sm font-medium">
                              {discount.code}
                            </span>
                            <span className="text-xs text-muted">
                              {discount.discount_value}
                              {discount.discount_type === "percentage" ? "% off" : " TND off"}
                              {" · "}
                              {discount.is_active ? "Active" : "Inactive"}
                              {discount.expires_at
                                ? ` · Expires ${formatDate(discount.expires_at)}`
                                : ""}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-xs text-muted">
                    Selected codes and their status will appear in the email.
                  </p>
                </Field>
                {emailMessage && <p className="text-sm text-success">{emailMessage}</p>}
                <Button type="submit" disabled={sendingEmail || !emailBody.trim()}>
                  {sendingEmail ? "Sending…" : "Send email"}
                </Button>
              </form>
            )}
          </Card>

          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Promo codes</h2>
                <p className="text-xs text-muted">Codes use the existing store discount system.</p>
              </div>
              <Link to={`/discounts/new?collaboratorId=${id}`}>
                <Button>Create promo code</Button>
              </Link>
            </div>
            {discounts.length === 0 ? (
              <EmptyState message="No promo codes are assigned to this collaborator." />
            ) : (
              <div className="space-y-3">
                {discounts.map((discount) => (
                  <div
                    key={discount.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {discount.products.slice(0, 3).map((product) => (
                        <img
                          key={product.id}
                          src={product.image_url}
                          alt=""
                          className="h-9 w-9 rounded object-cover"
                        />
                      ))}
                      <div className="min-w-0">
                        <p className="font-mono font-medium">{discount.code}</p>
                        <p className="text-xs text-muted">
                          {discount.discount_value}
                          {discount.discount_type === "percentage" ? "%" : " TND"}
                          {" · "}
                          {discount.usage_count}/{discount.usage_limit ?? "Unlimited"} uses
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={discount.is_active ? "success" : "neutral"}>
                        {discount.is_active ? "Active" : "Inactive"}
                      </Badge>
                      <Link to={`/discounts/${discount.id}/edit`}>
                        <Button variant="ghost">Manage</Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-semibold">Activity history</h2>
            <form onSubmit={addActivity} className="mb-6 space-y-3 rounded-md bg-background p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Activity type">
                  <Select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value as ActivityType)}
                  >
                    {Object.entries(activityTypeLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Date and time">
                  <Input
                    type="datetime-local"
                    value={occurredAt}
                    onChange={(e) => setOccurredAt(e.target.value)}
                    required
                  />
                </Field>
              </div>
              <Field label="Title">
                <Input
                  value={activityTitle}
                  onChange={(e) => setActivityTitle(e.target.value)}
                  maxLength={160}
                  required
                />
              </Field>
              <Field label="Description">
                <Textarea
                  value={activityDescription}
                  onChange={(e) => setActivityDescription(e.target.value)}
                  maxLength={5000}
                />
              </Field>
              <Button type="submit" disabled={savingActivity || !activityTitle.trim()}>
                {savingActivity ? "Adding…" : "Add activity"}
              </Button>
            </form>

            {activities.length === 0 ? (
              <EmptyState message="No activity recorded yet." />
            ) : (
              <ol className="space-y-4">
                {activities.map((activity) => (
                  <li key={activity.id} className="relative border-l border-border pb-1 pl-4">
                    <span className="absolute -left-1 top-1 h-2 w-2 rounded-full bg-accent" />
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-medium">{activity.title}</p>
                      <time className="text-xs text-muted">{formatDate(activity.occurred_at)}</time>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {activityTypeLabels[activity.activity_type]}
                    </p>
                    {activity.description && (
                      <p className="mt-2 whitespace-pre-wrap text-sm">{activity.description}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <h2 className="mb-2 text-base font-semibold">Quick overview</h2>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Platform</dt>
                <dd>{collaboratorPlatformLabels[collaborator.platform]}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Category</dt>
                <dd>{collaboratorCategoryLabels[collaborator.category]}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Collaboration type</dt>
                <dd>{collaborationTypeLabels[collaborator.collaboration_type]}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Associated products</dt>
                <dd>{selectedProductIds.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Promo codes</dt>
                <dd>{discounts.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Promo code uses</dt>
                <dd>{discounts.reduce((sum, discount) => sum + discount.usage_count, 0)}</dd>
              </div>
            </dl>
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete collaborator?"
        message="This deletes the collaborator and their product links. Promo codes remain in the store but become unassigned, and activity history is retained with the collaborator name."
        loading={deleting}
        onConfirm={removeCollaborator}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
