import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { findActiveDiscountByCode, findActivePublicDiscount } from "@/lib/discounts.server";
import { normalizePromoCode } from "@/lib/discounts";
import { enforcePublicSubmissionRateLimit } from "@/server/public-submission-rate-limit.server";

export const getActivePublicDiscount = createServerFn({ method: "GET" }).handler(async () =>
  findActivePublicDiscount(),
);

const validatePromoSchema = z.object({
  code: z.string().trim().min(1).max(40),
  productSlugs: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
});

export const validatePromoCode = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => validatePromoSchema.parse(input))
  .handler(async ({ data }) => {
    if (!(await enforcePublicSubmissionRateLimit("promo"))) {
      return {
        ok: false as const,
        error: "Too many promo-code checks. Please try again later.",
      };
    }

    const discount = await findActiveDiscountByCode(data.code, data.productSlugs);

    if (!discount) {
      return {
        ok: false as const,
        error: "Invalid or inactive discount code.",
      };
    }

    return {
      ok: true as const,
      code: normalizePromoCode(discount.code),
      discountType: discount.discountType,
      discountValue: discount.discountValue,
      eligibleProductSlugs: discount.eligibleProductSlugs,
    };
  });
