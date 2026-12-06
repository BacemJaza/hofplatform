export type ProductSupport = {
  enabled: boolean;
  name: string;
  /** Additional price in TND (stored as support_price_eur in the database). */
  price: string;
};

export type Product = {
  id?: string;
  slug: string;
  name: string;
  label: string;
  width_cm: number;
  height_cm: number;
  /** Price in TND (stored as price_eur in the database). */
  price: string;
  discount_percent: number;
  /** Primary/cover image (first gallery entry). */
  image: string;
  /** Ordered gallery; first entry is always the primary image. */
  images: string[];
  story: string;
  tags: string[];
  is_active: boolean;
  status: "active" | "inactive" | "coming_soon";
  /** Available units; 0 means out of stock (pre-order when active). */
  quantity: number;
  support: ProductSupport;
};

const LOW_STOCK_THRESHOLD = 3;

function stockPriority(product: Product): number {
  if (product.status !== "active" || !product.is_active) return 4;
  if (product.quantity <= 0) return 2;
  return product.quantity <= LOW_STOCK_THRESHOLD ? 0 : 1;
}

export function prioritizeProductsByStock(products: Product[]): Product[] {
  const shuffled = [...products];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return shuffled.sort((a, b) => stockPriority(a) - stockPriority(b));
}

export function formatCategoryLabel(label: string): string {
  return label
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_match, separator: string, letter: string) =>
      separator + letter.toLocaleUpperCase(),
    );
}

export function discountedPrice(price: string | number, discountPercent: number): number {
  const basePrice = typeof price === "number" ? price : Number(price) || 0;
  const percent = Math.min(100, Math.max(0, discountPercent || 0));
  return Math.round(basePrice * (1 - percent / 100) * 1000) / 1000;
}

export function isInStock(product: Pick<Product, "quantity">): boolean {
  return product.quantity > 0;
}

export function isOutOfStock(product: Pick<Product, "quantity" | "is_active">): boolean {
  return product.is_active && product.quantity === 0;
}

export function canPreOrder(product: Pick<Product, "quantity" | "is_active">): boolean {
  return product.is_active && product.quantity === 0;
}

export function isComingSoon(product: Pick<Product, "status">): boolean {
  return product.status === "coming_soon";
}

export function maxPurchasableQty(product: Pick<Product, "quantity">): number {
  return isInStock(product) ? Math.min(20, product.quantity) : 20;
}

/** Resolve a stable gallery list, falling back to the primary image. */
export function productImages(product: Pick<Product, "image" | "images">): string[] {
  if (product.images?.length) return product.images;
  return product.image ? [product.image] : [];
}

/** Pick a random gallery image for hover, preferring non-primary when available. */
export function pickHoverImage(images: string[]): string | null {
  if (images.length < 2) return null;
  const alt = images.slice(1);
  return alt[Math.floor(Math.random() * alt.length)] ?? null;
}
