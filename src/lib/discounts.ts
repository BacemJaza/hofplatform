export function normalizePromoCode(code: string): string {
  return code.trim().toUpperCase();
}

export function calculateDiscountAmount(
  subtotal: number,
  discountType: "percentage" | "fixed",
  discountValue: number,
): number {
  if (discountType === "percentage") {
    const amount = Math.round(subtotal * (discountValue / 100) * 100) / 100;
    return Math.min(subtotal, amount);
  }
  return Math.min(subtotal, discountValue);
}
