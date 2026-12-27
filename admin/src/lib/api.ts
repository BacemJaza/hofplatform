class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function formatFieldErrors(error: unknown): string {
  if (!error || typeof error !== "object") return "Request failed";
  const parts: string[] = [];
  for (const [field, value] of Object.entries(error as Record<string, unknown>)) {
    if (Array.isArray(value) && value.length > 0) {
      parts.push(`${field}: ${value.join(", ")}`);
    } else if (typeof value === "string" && value) {
      parts.push(`${field}: ${value}`);
    }
  }
  return parts.length > 0 ? parts.join(" · ") : "Please check the form fields.";
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const isFormData = options?.body instanceof FormData;
  const res = await fetch(path, {
    ...options,
    headers: {
      ...(!isFormData ? { "Content-Type": "application/json" } : {}),
      ...options?.headers,
    },
    credentials: "include",
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    const message =
      typeof body.error === "string"
        ? body.error
        : body.error && typeof body.error === "object"
          ? formatFieldErrors(body.error)
          : res.status === 401
            ? "Unauthorized"
            : "Request failed";
    throw new ApiError(message, res.status, body.error);
  }

  return body as T;
}

export const api = {
  notifications: {
    publicKey: () => request<{ publicKey: string | null }>("/api/notifications/public-key"),
    subscribe: (subscription: {
      endpoint: string;
      expirationTime: number | null;
      keys: { p256dh: string; auth: string };
    }) =>
      request<{ ok: true }>("/api/notifications/subscriptions", {
        method: "POST",
        body: JSON.stringify(subscription),
      }),
    unsubscribe: (endpoint: string) =>
      request<{ ok: true }>("/api/notifications/subscriptions", {
        method: "DELETE",
        body: JSON.stringify({ endpoint }),
      }),
  },
  auth: {
    me: () => request<{ authenticated: boolean }>("/api/auth/me"),
    login: (code: string) =>
      request<{ ok: true }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ code }),
      }),
    logout: () => request<{ ok: true }>("/api/auth/logout", { method: "POST" }),
  },

  products: {
    bulkUpdate: (data:
      | { action: "price"; ids: string[]; price_eur: number }
      | { action: "schedule"; ids: string[]; scheduled_activation_at: string }
      | { action: "story"; ids: string[]; story: string }) =>
      request<{ products: import("./types").Product[] }>("/api/products/bulk", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    uploadImage: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<{ url: string }>("/api/products/image-upload", {
        method: "POST",
        body: form,
      });
    },
    list: () => request<{ products: import("./types").Product[] }>("/api/products"),
    get: (id: string) => request<{ product: import("./types").Product }>(`/api/products/${id}`),
    create: (data: {
      slug: string;
      name: string;
      label: string;
      width_cm: number;
      height_cm: number;
      price_eur: number;
      discount_percent: number;
      quantity: number;
      image_urls: string[];
      story: string;
      tags: string[];
      is_active: boolean;
      status: "active" | "inactive" | "coming_soon";
      scheduled_activation_at: string | null;
      support_enabled: boolean;
      support_name: string | null;
      support_price_eur: number | null;
    }) =>
      request<{ product: import("./types").Product }>("/api/products", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<{
        slug: string;
        name: string;
        label: string;
        width_cm: number;
        height_cm: number;
        price_eur: number;
        discount_percent: number;
        quantity: number;
        image_urls: string[];
        story: string;
        tags: string[];
        is_active: boolean;
        status?: "active" | "inactive" | "coming_soon";
        scheduled_activation_at: string | null;
        support_enabled: boolean;
        support_name: string | null;
        support_price_eur: number | null;
      }>,
    ) =>
      request<{ product: import("./types").Product }>(`/api/products/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    setStatus: (id: string, status: "active" | "inactive" | "coming_soon") =>
      request<{ product: import("./types").Product }>(`/api/products/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    delete: (id: string) => request<{ ok: true }>(`/api/products/${id}`, { method: "DELETE" }),
  },

  orders: {
    list: () => request<{ orders: import("./types").Order[] }>("/api/orders"),
    get: (id: string) => request<{ order: import("./types").Order }>(`/api/orders/${id}`),
    create: (
      data: Omit<import("./types").Order, "id" | "created_at"> & {
        delivery_fee?: number;
      },
    ) =>
      request<{ order: import("./types").Order }>("/api/orders", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<import("./types").Order>) =>
      request<{ order: import("./types").Order }>(`/api/orders/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) => request<{ ok: true }>(`/api/orders/${id}`, { method: "DELETE" }),
  },

  preOrders: {
    list: () => request<{ preOrders: import("./types").PreOrder[] }>("/api/pre-orders"),
    get: (id: string) => request<{ preOrder: import("./types").PreOrder }>(`/api/pre-orders/${id}`),
    delete: (id: string) => request<{ ok: true }>(`/api/pre-orders/${id}`, { method: "DELETE" }),
    activate: (id: string) =>
      request<{ ok: true; order: import("./types").Order }>(`/api/pre-orders/${id}/activate`, {
        method: "POST",
      }),
  },

  messages: {
    list: () => request<{ messages: import("./types").Message[] }>("/api/messages"),
    get: (id: string) => request<{ message: import("./types").Message }>(`/api/messages/${id}`),
    delete: (id: string) => request<{ ok: true }>(`/api/messages/${id}`, { method: "DELETE" }),
  },

  settings: {
    get: () => request<{ settings: import("./types").SiteSettings }>("/api/settings"),
    update: (data: { delivery_fee_tnd: number; maintenance_mode: boolean }) =>
      request<{ settings: import("./types").SiteSettings }>("/api/settings", {
        method: "PUT",
        body: JSON.stringify(data),
      }),
  },

  sales: {
    stats: (params: {
      from: string;
      to: string;
      granularity: import("./types").SalesGranularity;
    }) => {
      const search = new URLSearchParams({
        from: params.from,
        to: params.to,
        granularity: params.granularity,
      });
      return request<{ stats: import("./types").SalesStats }>(`/api/sales?${search.toString()}`);
    },
  },

  expenses: {
    list: (params: { from: string; to: string; page?: number; pageSize?: number; q?: string }) => {
      const search = new URLSearchParams({
        from: params.from,
        to: params.to,
        page: String(params.page ?? 1),
        pageSize: String(params.pageSize ?? 25),
      });
      if (params.q?.trim()) search.set("q", params.q.trim());
      return request<{
        expenses: import("./types").Expense[];
        pagination: import("./types").ExpensePagination;
      }>(`/api/expenses?${search.toString()}`);
    },
    dashboard: (params: { from: string; to: string }) => {
      const search = new URLSearchParams({ from: params.from, to: params.to });
      return request<{ dashboard: import("./types").BillingDashboard }>(
        `/api/expenses/dashboard?${search.toString()}`,
      );
    },
    get: (id: string) => request<{ expense: import("./types").Expense }>(`/api/expenses/${id}`),
    create: (data: {
      invoice_number?: string | null;
      supplier_name?: string | null;
      title: string;
      description?: string | null;
      category: string;
      payment_date: string;
      payment_status: import("./types").ExpensePaymentStatus;
      amount_ht: number;
      vat_enabled: boolean;
      vat_rate?: number | null;
      currency?: string;
      notes?: string | null;
    }) =>
      request<{ expense: import("./types").Expense }>("/api/expenses", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<{
        invoice_number: string | null;
        supplier_name: string | null;
        title: string;
        description: string | null;
        category: string;
        payment_date: string;
        payment_status: import("./types").ExpensePaymentStatus;
        amount_ht: number;
        vat_enabled: boolean;
        vat_rate: number | null;
        currency: string;
        notes: string | null;
      }>,
    ) =>
      request<{ expense: import("./types").Expense }>(`/api/expenses/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    void: (id: string) =>
      request<{ expense: import("./types").Expense }>(`/api/expenses/${id}/void`, {
        method: "PATCH",
      }),
    attachmentUrl: (id: string) => request<{ url: string }>(`/api/expenses/${id}/attachment-url`),
    uploadAttachment: async (id: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/expenses/${id}/attachment`, {
        method: "POST",
        body: form,
        credentials: "include",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ApiError(
          typeof body.error === "string" ? body.error : "Upload failed",
          res.status,
          body.error,
        );
      }
      return body as { expense: import("./types").Expense };
    },
    downloadPdf: async (id: string, filename: string) => {
      const res = await fetch(`/api/expenses/${id}/pdf`, { credentials: "include" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new ApiError(
          typeof body.error === "string" ? body.error : "PDF download failed",
          res.status,
          body.error,
        );
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    },
  },

  discounts: {
    list: () => request<{ discounts: import("./types").Discount[] }>("/api/discounts"),
    get: (id: string) =>
      request<{ discount: import("./types").Discount & { product_ids: string[] } }>(
        `/api/discounts/${id}`,
      ),
    create: (data: {
      code: string;
      discount_type: "percentage" | "fixed";
      discount_value: number;
      is_public?: boolean;
      starts_at?: string | null;
      expires_at?: string | null;
      usage_limit?: number | null;
      max_uses_per_customer?: number | null;
      collaborator_id?: string | null;
      product_ids?: string[];
      is_active?: boolean;
    }) =>
      request<{ discount: import("./types").Discount }>("/api/discounts", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<{
        code: string;
        discount_type: "percentage" | "fixed";
        discount_value: number;
        is_public: boolean;
        starts_at: string | null;
        expires_at: string | null;
        usage_limit: number | null;
        max_uses_per_customer: number | null;
        collaborator_id: string | null;
        product_ids: string[];
        is_active: boolean;
      }>,
    ) =>
      request<{ discount: import("./types").Discount }>(`/api/discounts/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    setStatus: (id: string, is_active: boolean) =>
      request<{ discount: import("./types").Discount }>(`/api/discounts/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      }),
    delete: (id: string) => request<{ ok: true }>(`/api/discounts/${id}`, { method: "DELETE" }),
  },

  collaborators: {
    dashboard: () =>
      request<{
        stats: import("./types").CollaboratorDashboardStats;
        recentActivities: Array<
          import("./types").CollaboratorActivity & {
            collaborator: { id: string; full_name: string } | null;
          }
        >;
      }>("/api/collaborators/dashboard"),
    list: () => request<{ collaborators: import("./types").Collaborator[] }>("/api/collaborators"),
    get: (id: string) =>
      request<{
        collaborator: import("./types").Collaborator;
        products: Array<{ product_id: string; product: import("./types").Product | null }>;
        discounts: Array<
          import("./types").Discount & {
            products: Array<
              Pick<import("./types").Product, "id" | "name" | "image_url" | "image_urls">
            >;
          }
        >;
        activities: import("./types").CollaboratorActivity[];
      }>(`/api/collaborators/${id}`),
    create: (
      data: Omit<import("./types").Collaborator, "id" | "created_at" | "updated_at"> & {
        product_ids: string[];
      },
    ) =>
      request<{ collaborator: import("./types").Collaborator }>("/api/collaborators", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<Omit<import("./types").Collaborator, "id" | "created_at" | "updated_at">> & {
        product_ids?: string[];
      },
    ) =>
      request<{ collaborator: import("./types").Collaborator }>(`/api/collaborators/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    addActivity: (
      id: string,
      data: {
        activity_type: import("./types").CollaboratorActivity["activity_type"];
        title: string;
        description?: string | null;
        occurred_at?: string;
      },
    ) =>
      request<{ activity: import("./types").CollaboratorActivity }>(
        `/api/collaborators/${id}/activities`,
        { method: "POST", body: JSON.stringify(data) },
      ),
    sendEmail: (
      id: string,
      data: {
        subject: string;
        heading: string;
        body: string;
        productIds: string[];
        promoCodeIds: string[];
      },
    ) =>
      request<{ ok: true; activityRecorded: boolean }>(`/api/collaborators/${id}/email`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    delete: (id: string) => request<{ ok: true }>(`/api/collaborators/${id}`, { method: "DELETE" }),
  },
};

export { ApiError };
