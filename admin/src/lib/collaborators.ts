import type {
  CollaborationType,
  CollaboratorCategory,
  CollaboratorPlatform,
  CollaboratorStatus,
} from "./types";

export const collaboratorStatusLabels: Record<CollaboratorStatus, string> = {
  to_contact: "To contact",
  contacted: "Contacted",
  interested: "Interested",
  not_interested: "Not interested",
};

export const collaboratorPlatformLabels: Record<CollaboratorPlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  facebook: "Facebook",
  other: "Other",
};

export const collaboratorCategoryLabels: Record<CollaboratorCategory, string> = {
  influencer: "Influencer",
  content_creator: "Content creator",
  brand_ambassador: "Brand ambassador",
  photographer: "Photographer",
  brand: "Brand",
  other: "Other",
};

export const collaborationTypeLabels: Record<CollaborationType, string> = {
  gifted_product: "Gifted product",
  paid_promotion: "Paid promotion",
  product_exchange: "Product exchange",
  sponsorship: "Sponsorship",
  other: "Other",
};

export const activityTypeLabels = {
  contact: "Initial contact",
  follow_up: "Follow-up",
  response: "Response",
  status_change: "Status change",
  product: "Product",
  promo_code: "Promo code",
  agreement: "Agreement",
  note: "Note",
  other: "Other",
} as const;
