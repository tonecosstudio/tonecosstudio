import type { CollectionPlan } from "@/services/pricing/collection-plans-service";

/** Como o cliente paga a coleção: uma parcela por peça ou tudo de uma vez. */
export type CollectionPaymentMode = "monthly" | "full";

export type CollectionPaymentRules = {
  monthlyEnabled: boolean;
  fullEnabled: boolean;
  /** Desconto extra para quem paga tudo de uma vez, em %. */
  fullDiscountPercent: number;
};

export const DEFAULT_COLLECTION_PAYMENT: CollectionPaymentRules = {
  monthlyEnabled: true,
  fullEnabled: true,
  fullDiscountPercent: 0,
};

export function enabledPaymentModes(
  rules: CollectionPaymentRules,
): CollectionPaymentMode[] {
  return [
    ...(rules.monthlyEnabled ? (["monthly"] as const) : []),
    ...(rules.fullEnabled ? (["full"] as const) : []),
  ];
}

const cents = (value: number) => Math.round(value * 100) / 100;

/** No mensal são tantas parcelas quantas peças, uma por envio. */
export function collectionPayment(
  plan: Pick<CollectionPlan, "pieces" | "price">,
  mode: CollectionPaymentMode,
  rules: CollectionPaymentRules,
): { installments: number; installment: number; total: number } {
  const total =
    mode === "full"
      ? cents(plan.price * (1 - rules.fullDiscountPercent / 100))
      : plan.price;
  const installments = mode === "monthly" ? plan.pieces : 1;
  return { installments, installment: cents(total / installments), total };
}
