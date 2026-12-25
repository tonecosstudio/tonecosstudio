import { addMonths, monthOf } from "@/services/collections/collection-calendar";
import type { DeskDelivery } from "./collections-desk-service";

/** Cada peça vale uma parte igual do total, no pagamento mensal ou no único. */
const share = (delivery: DeskDelivery) => delivery.total / delivery.pieces;
const sum = (deliveries: DeskDelivery[]) =>
  deliveries.reduce((total, delivery) => total + share(delivery), 0);

/** Produção e envio já combinados, mas ainda sem sair da oficina. */
export const toMake = (delivery: DeskDelivery) =>
  delivery.status === "scheduled" || delivery.status === "in_production";

/** Peça sem pagamento que sai até o mês que vem; no pagamento único, vale o plano inteiro. */
export function chargesDue(
  deliveries: DeskDelivery[],
  now = new Date(),
): { subscriptions: number; amount: number } {
  const limit = addMonths(monthOf(now), 1);
  const unpaid = deliveries.filter((delivery) => !delivery.paid);
  const late = new Set(
    unpaid
      .filter((delivery) => delivery.month <= limit)
      .map((delivery) => delivery.subscriptionId),
  );
  const due = unpaid.filter(
    (delivery) =>
      late.has(delivery.subscriptionId) &&
      (delivery.mode === "full" || delivery.month <= limit),
  );
  return { subscriptions: late.size, amount: sum(due) };
}

export function collectionMoney(deliveries: DeskDelivery[], now = new Date()) {
  const paid = deliveries.filter((delivery) => delivery.paid);
  return {
    received: sum(paid),
    payers: new Set(paid.map((delivery) => delivery.subscriptionId)).size,
    owed: sum(deliveries.filter((delivery) => !delivery.paid)),
    due: chargesDue(deliveries, now),
  };
}
