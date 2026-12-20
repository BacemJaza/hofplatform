export type Product = {
  id: string;
  slug: string;
  name: string;
  label: string;
  width_cm: number;
  height_cm: number;
  price_eur: number;
  discount_percent: number;
  quantity: number;
  image_url: string;
  image_urls: string[];
  story: string;
  tags: string[];
  is_active: boolean;
  status: "active" | "inactive" | "coming_soon";
  scheduled_activation_at: string | null;
  support_enabled: boolean;
  support_name: string | null;
  support_price_eur: number | null;
  created_at: string;
  updated_at: string;
};

export type OrderItem = {
  slug: string;
  qty: number;
  unit_price_tnd: number;
  line_total_tnd: number;
  with_support?: boolean;
  support_qty?: number;
  without_support_qty?: number;
  support_name?: string | null;
  support_unit_price_tnd?: number;
  is_pre_order?: boolean;
};

export type Order = {
  id: string;
  order_ref: string;
  customer_name: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  notes: string | null;
  items: OrderItem[];
  total: number;
  delivery_fee: number;
  promo_code: string | null;
  discount_percent: number | null;
  discount_amount: number;
  currency: string;
  status: string;
  created_at: string;
};

export type PreOrderItem = {
  slug: string;
  qty: number;
  unit_price_tnd: number;
  line_total_tnd: number;
  with_support?: boolean;
  support_name?: string | null;
  support_unit_price_tnd?: number;
};

export type PreOrder = {
  id: string;
  pre_order_ref: string;
  customer_name: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  notes: string | null;
  items: PreOrderItem[];
  total: number;
  delivery_fee: number;
  currency: string;
  status: string;
  created_at: string;
};

export type SiteSettings = {
  id: number;
  delivery_fee_tnd: number;
  maintenance_mode: boolean;
  updated_at: string;
};

export type Message = {
  id: string;
  full_name: string;
  email: string;
  notes: string;
  created_at: string;
};

export type Discount = {
  id: string;
  code: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  discount_percent: number;
  is_public: boolean;
  usage_count: number;
  starts_at: string | null;
  expires_at: string | null;
  usage_limit: number | null;
  max_uses_per_customer: number | null;
  collaborator_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export const COLLABORATOR_STATUSES = [
  "to_contact",
  "contacted",
  "interested",
  "not_interested",
] as const;
export type CollaboratorStatus = (typeof COLLABORATOR_STATUSES)[number];
export type CollaboratorPlatform =
  | "instagram"
  | "tiktok"
  | "youtube"
  | "facebook"
  | "other";
export type CollaboratorCategory =
  | "influencer"
  | "content_creator"
  | "brand_ambassador"
  | "photographer"
  | "brand"
  | "other";
export type CollaborationType =
  | "gifted_product"
  | "paid_promotion"
  | "product_exchange"
  | "sponsorship"
  | "other";

export type Collaborator = {
  id: string;
  full_name: string;
  username: string | null;
  profile_image_url: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  platform: CollaboratorPlatform;
  profile_url: string | null;
  category: CollaboratorCategory;
  status: CollaboratorStatus;
  first_contacted_at: string | null;
  last_contact_at: string | null;
  next_follow_up_at: string | null;
  collaboration_type: CollaborationType;
  description: string | null;
  internal_notes: string | null;
  deliverables: string[];
  budget_tnd: number | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
};

export type CollaboratorActivity = {
  id: string;
  collaborator_id: string | null;
  collaborator_name: string;
  activity_type:
    | "contact"
    | "follow_up"
    | "response"
    | "status_change"
    | "product"
    | "promo_code"
    | "agreement"
    | "note"
    | "other";
  title: string;
  description: string | null;
  occurred_at: string;
  created_at: string;
};

export type CollaboratorDashboardStats = {
  total: number;
  toContact: number;
  contacted: number;
  interested: number;
  notInterested: number;
  overdueFollowUps: number;
};

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type SalesGranularity = "daily" | "monthly" | "yearly";

export type SalesSummary = {
  totalRevenue: number;
  orderCount: number;
  averageOrderValue: number;
  productsSold: number;
  currency: string;
};

export type OrdersByStatus = {
  completed: number;
  pending: number;
  cancelled: number;
};

export type RevenuePoint = {
  period: string;
  label: string;
  revenue: number;
  orders: number;
};

export type TopProduct = {
  slug: string;
  name: string;
  quantity: number;
  revenue: number;
};

export type RecentOrder = {
  id: string;
  order_ref: string;
  customer_name: string;
  total: number;
  currency: string;
  status: string;
  created_at: string;
};

export type SalesStats = {
  summary: SalesSummary;
  ordersByStatus: OrdersByStatus;
  revenueSeries: RevenuePoint[];
  topProducts: TopProduct[];
  recentOrders: RecentOrder[];
};

export type ExpensePaymentStatus = "paid" | "pending";
export type ExpenseRecordStatus = "active" | "voided";

export type Expense = {
  id: string;
  invoice_number: string | null;
  supplier_name: string | null;
  title: string;
  description: string | null;
  category: string;
  payment_date: string;
  amount_ht: number;
  vat_rate: number | null;
  vat_amount: number;
  amount_ttc: number;
  currency: string;
  payment_status: ExpensePaymentStatus;
  attachment_path: string | null;
  notes: string | null;
  status: ExpenseRecordStatus;
  created_at: string;
  updated_at: string;
};

export type ExpensePagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type BillingDashboard = {
  revenue: number;
  paidExpenses: number;
  pendingExpenses: number;
  net: number;
  currency: string;
  expensesByCategory: { category: string; totalTtc: number }[];
  monthlySeries: { period: string; revenue: number; expenses: number; net: number }[];
};
