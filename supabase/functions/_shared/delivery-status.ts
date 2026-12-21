export type DeliveryStatus =
  | "scheduled"
  | "pending_choice"
  | "confirmed"
  | "in_production"
  | "shipped"
  | "delivered"
  | "revealed"
  | "cancelled";

export const VALID_DELIVERY_STATUSES: readonly DeliveryStatus[] = [
  "scheduled",
  "pending_choice",
  "confirmed",
  "in_production",
  "shipped",
  "delivered",
  "revealed",
  "cancelled",
];

const VALID_CURRENT_DELIVERY_STATUSES: readonly string[] = [
  "pending",
  ...VALID_DELIVERY_STATUSES,
];

const FORWARD_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  scheduled: ["pending_choice", "confirmed", "cancelled"],
  pending_choice: ["confirmed", "cancelled"],
  confirmed: ["in_production", "cancelled"],
  in_production: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: ["revealed"],
  revealed: [],
  cancelled: [],
};

/**
 * Status inicial/legado de uma entrega: `subscription_deliveries.status`
 * nasce "pending" (DEFAULT da coluna) e entregas legadas podem estar
 * nele. É um status ATUAL válido (ver VALID_CURRENT_DELIVERY_STATUSES e
 * o ramo de saída em isValidDeliveryStatusTransition), mas NUNCA um
 * destino válido: isDeliveryStatus o rejeita como destino, igual à
 * validação de destino da RPC admin_update_subscription_delivery_status.
 * Ele aparece como alvo em REVERSE_TRANSITIONS porque a tabela espelha,
 * transição a transição, a função SQL
 * admin_is_valid_subscription_delivery_transition (migration
 * 20261215122300); essas entradas são inalcançáveis por desenho — o
 * guarda de destino retorna false antes de consultá-las.
 */
type LegacyDeliveryStatus = "pending";

type DeliveryTransitionTarget = DeliveryStatus | LegacyDeliveryStatus;

const REVERSE_TRANSITIONS: Partial<Record<DeliveryStatus, DeliveryTransitionTarget[]>> = {
  pending_choice: ["scheduled", "pending"],
  confirmed: ["pending_choice", "scheduled", "pending"],
  in_production: ["confirmed"],
  shipped: ["in_production"],
  delivered: ["shipped"],
  revealed: ["delivered"],
};

export function isDeliveryStatus(value: unknown): value is DeliveryStatus {
  return typeof value === "string" && VALID_DELIVERY_STATUSES.includes(value as DeliveryStatus);
}

export function isValidDeliveryStatusTransition(
  currentStatus: string,
  newStatus: string,
  options: { allowSameStatus?: boolean; allowReverse?: boolean } = {},
): boolean {
  if (options.allowSameStatus && currentStatus === newStatus) return true;
  if (!VALID_CURRENT_DELIVERY_STATUSES.includes(currentStatus) || !isDeliveryStatus(newStatus)) {
    return false;
  }

  if (currentStatus === "pending") {
    return ["scheduled", "pending_choice", "confirmed", "cancelled"].includes(newStatus);
  }

  const typedCurrentStatus = currentStatus as DeliveryStatus;

  if (FORWARD_TRANSITIONS[typedCurrentStatus].includes(newStatus)) return true;
  if (options.allowReverse === false) return false;

  return (REVERSE_TRANSITIONS[typedCurrentStatus] || []).includes(newStatus);
}
