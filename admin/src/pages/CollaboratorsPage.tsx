import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import type {
  Collaborator,
  CollaboratorActivity,
  CollaboratorDashboardStats,
  Discount,
} from "@/lib/types";
import {
  activityTypeLabels,
  collaborationTypeLabels,
  collaboratorCategoryLabels,
  collaboratorPlatformLabels,
  collaboratorStatusLabels,
} from "@/lib/collaborators";
import { formatDate } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Select,
  Spinner,
} from "@/components/ui";

type SortKey = "created_at" | "last_contact_at" | "next_follow_up_at";
type PromoFilter = "all" | "active" | "inactive" | "none";

const blankStats: CollaboratorDashboardStats = {
  total: 0,
  toContact: 0,
  contacted: 0,
  interested: 0,
  notInterested: 0,
  overdueFollowUps: 0,
};

function isFollowUpDue(collaborator: Collaborator) {
  return Boolean(
    collaborator.next_follow_up_at &&
    collaborator.next_follow_up_at < new Date().toISOString().slice(0, 10) &&
    collaborator.status !== "not_interested",
  );
}

function isFollowUpSoon(collaborator: Collaborator) {
  if (!collaborator.next_follow_up_at || isFollowUpDue(collaborator)) return false;
  const daysUntil = Math.ceil(
    (new Date(`${collaborator.next_follow_up_at}T00:00:00`).getTime() - Date.now()) /
      (24 * 60 * 60 * 1000),
  );
  return daysUntil >= 0 && daysUntil <= 7;
}

function isPromoUsable(discount: Discount) {
  const now = Date.now();
  return (
    discount.is_active &&
    (!discount.starts_at || new Date(discount.starts_at).getTime() <= now) &&
    (!discount.expires_at || new Date(discount.expires_at).getTime() > now) &&
    (discount.usage_limit == null || discount.usage_count < discount.usage_limit)
  );
}

function statusTone(status: Collaborator["status"]): "neutral" | "success" | "danger" | "warning" {
  if (status === "interested") return "success";
  if (status === "not_interested") return "danger";
  return status === "contacted" ? "warning" : "neutral";
}

export function CollaboratorsPage() {
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [stats, setStats] = useState(blankStats);
  const [activities, setActivities] = useState<
    Array<CollaboratorActivity & { collaborator: { id: string; full_name: string } | null }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [promoFilter, setPromoFilter] = useState<PromoFilter>("all");
  const [contactFrom, setContactFrom] = useState("");
  const [contactTo, setContactTo] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");

  useEffect(() => {
    (async () => {
      try {
        const [dashboard, collaboratorResponse, discountResponse] = await Promise.all([
          api.collaborators.dashboard(),
          api.collaborators.list(),
          api.discounts.list(),
        ]);
        setStats(dashboard.stats);
        setActivities(dashboard.recentActivities);
        setCollaborators(collaboratorResponse.collaborators);
        setDiscounts(discountResponse.discounts);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load collaborators.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const promoByCollaborator = new Map<string, Discount[]>();
    for (const discount of discounts) {
      if (!discount.collaborator_id) continue;
      const current = promoByCollaborator.get(discount.collaborator_id) ?? [];
      current.push(discount);
      promoByCollaborator.set(discount.collaborator_id, current);
    }

    return collaborators
      .filter((collaborator) => {
        if (
          query &&
          ![
            collaborator.full_name,
            collaborator.username ?? "",
            collaborator.email ?? "",
            collaborator.profile_url ?? "",
          ].some((value) => value.toLowerCase().includes(query))
        )
          return false;
        if (statusFilter !== "all" && collaborator.status !== statusFilter) return false;
        if (platformFilter !== "all" && collaborator.platform !== platformFilter) return false;
        if (categoryFilter !== "all" && collaborator.category !== categoryFilter) return false;
        if (typeFilter !== "all" && collaborator.collaboration_type !== typeFilter) return false;
        if (
          contactFrom &&
          (!collaborator.first_contacted_at || collaborator.first_contacted_at < contactFrom)
        ) {
          return false;
        }
        if (
          contactTo &&
          (!collaborator.first_contacted_at || collaborator.first_contacted_at > contactTo)
        ) {
          return false;
        }

        const collaboratorDiscounts = promoByCollaborator.get(collaborator.id) ?? [];
        if (promoFilter === "active" && !collaboratorDiscounts.some(isPromoUsable)) {
          return false;
        }
        if (
          promoFilter === "inactive" &&
          !collaboratorDiscounts.some((discount) => !isPromoUsable(discount))
        ) {
          return false;
        }
        if (promoFilter === "none" && collaboratorDiscounts.length > 0) return false;
        return true;
      })
      .sort((a, b) => {
        const aValue = a[sortKey] ?? "";
        const bValue = b[sortKey] ?? "";
        if (!aValue && !bValue) return 0;
        if (!aValue) return 1;
        if (!bValue) return -1;
        const direction = sortKey === "next_follow_up_at" ? 1 : -1;
        return direction * aValue.localeCompare(bValue);
      });
  }, [
    collaborators,
    discounts,
    search,
    statusFilter,
    platformFilter,
    categoryFilter,
    typeFilter,
    promoFilter,
    contactFrom,
    contactTo,
    sortKey,
  ]);

  if (loading) return <Spinner />;

  const statCards = [
    ["Total collaborators", stats.total],
    ["To contact", stats.toContact],
    ["Contacted", stats.contacted],
    ["Interested", stats.interested],
    ["Not interested", stats.notInterested],
  ];

  return (
    <>
      <PageHeader
        title="Collaborators"
        description="Track creators, ambassadors, brands, and partnership opportunities."
        action={
          <Link to="/collaborators/new">
            <Button>New collaborator</Button>
          </Link>
        }
      />
      {error && <ErrorBanner message={error} />}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {statCards.map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-xs text-muted">{label}</p>
            <p className="mt-1 text-2xl font-semibold">{value}</p>
          </Card>
        ))}
      </div>
      {stats.overdueFollowUps > 0 && (
        <div className="mb-5 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {stats.overdueFollowUps} follow-up{stats.overdueFollowUps === 1 ? "" : "s"} overdue.
        </div>
      )}

      <Card className="mb-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            placeholder="Search name, username, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search collaborators"
          />
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            {Object.entries(collaboratorStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            aria-label="Filter by platform"
          >
            <option value="all">All platforms</option>
            {Object.entries(collaboratorPlatformLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {Object.entries(collaboratorCategoryLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by collaboration type"
          >
            <option value="all">All collaboration types</option>
            {Object.entries(collaborationTypeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            value={promoFilter}
            onChange={(e) => setPromoFilter(e.target.value as PromoFilter)}
            aria-label="Filter by promo code"
          >
            <option value="all">All promo code states</option>
            <option value="active">Has active code</option>
            <option value="inactive">Has inactive code</option>
            <option value="none">No promo code</option>
          </Select>
          <Input
            type="date"
            value={contactFrom}
            onChange={(e) => setContactFrom(e.target.value)}
            aria-label="Contacted from"
          />
          <Input
            type="date"
            value={contactTo}
            onChange={(e) => setContactTo(e.target.value)}
            aria-label="Contacted through"
          />
          <Select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            aria-label="Sort collaborators"
          >
            <option value="created_at">Newest created</option>
            <option value="last_contact_at">Most recently contacted</option>
            <option value="next_follow_up_at">Next follow-up</option>
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState message="No collaborators match these filters." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="border-b border-border bg-background/60 text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Collaborator</th>
                <th className="px-4 py-3 font-medium">Platform</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Budget</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Next follow-up</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((collaborator) => (
                <tr key={collaborator.id} className="hover:bg-background/40">
                  <td className="px-4 py-3">
                    <Link
                      to={`/collaborators/${collaborator.id}`}
                      className="flex items-center gap-3 font-medium hover:underline"
                    >
                      {collaborator.profile_image_url ? (
                        <img
                          src={collaborator.profile_image_url}
                          alt=""
                          className="h-9 w-9 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-background text-xs">
                          {collaborator.full_name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span>
                        <span className="block">{collaborator.full_name}</span>
                        {collaborator.username && (
                          <span className="text-xs font-normal text-muted">
                            {collaborator.username}
                          </span>
                        )}
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3">{collaboratorPlatformLabels[collaborator.platform]}</td>
                  <td className="px-4 py-3">{collaboratorCategoryLabels[collaborator.category]}</td>
                  <td className="px-4 py-3">
                    {collaborationTypeLabels[collaborator.collaboration_type]}
                  </td>
                  <td className="px-4 py-3">
                    {collaborator.budget_tnd != null ? `${collaborator.budget_tnd} TND` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(collaborator.status)}>
                      {collaboratorStatusLabels[collaborator.status]}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    {collaborator.next_follow_up_at ? (
                      <span
                        className={
                          isFollowUpDue(collaborator)
                            ? "font-medium text-danger"
                            : isFollowUpSoon(collaborator)
                              ? "font-medium text-amber-700"
                              : ""
                        }
                      >
                        {isFollowUpDue(collaborator) ? "Overdue · " : ""}
                        {formatDate(collaborator.next_follow_up_at)}
                      </span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/collaborators/${collaborator.id}`}>
                      <Button variant="ghost">View</Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">Recent activity</h2>
        {activities.length === 0 ? (
          <EmptyState message="Activity will appear here as you manage collaborations." />
        ) : (
          <div className="space-y-2">
            {activities.slice(0, 8).map((activity) => (
              <Card
                key={activity.id}
                className="flex flex-wrap items-center justify-between gap-2 p-4"
              >
                <div>
                  {activity.collaborator?.id ? (
                    <Link
                      to={`/collaborators/${activity.collaborator.id}`}
                      className="font-medium hover:underline"
                    >
                      {activity.collaborator.full_name}
                    </Link>
                  ) : (
                    <p className="font-medium">{activity.collaborator_name}</p>
                  )}
                  <p className="text-sm">{activity.title}</p>
                  {activity.description && (
                    <p className="mt-1 text-xs text-muted">{activity.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-muted">
                  <span>{activityTypeLabels[activity.activity_type]}</span>
                  <span>{formatDate(activity.occurred_at)}</span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
