export const TONART_PLAN_PIECE_COUNTS = [1, 3, 6, 12] as const;

export type TonartPlanPieceCount = (typeof TONART_PLAN_PIECE_COUNTS)[number];





type DeliveryChangeInput = {
  now: Date;
  plannedShippingAt: Date;
  cutoffDays: number;
  status: string;
  productionStartedAt?: Date | null;
};



/** Converts configured BRL/Coins decimal strings to integer hundredths. */
export function decimalToHundredths(value: string | number): number {
  const raw = typeof value === "number" ? String(value) : value.trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) throw new Error("tonart_amount_invalid");

  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  const result = whole * 100 + fraction;
  if (!Number.isSafeInteger(result)) throw new Error("tonart_amount_invalid");
  return result;
}






const CHANGEABLE_DELIVERY_STATES = new Set([
  "scheduled",
  "pending_choice",
  "confirmed",
]);

const PRODUCTION_STARTED_STATES = new Set([
  "in_production",
  "shipped",
  "in_transit",
  "delivered",
  "completed",
  "cancelled",
]);

function saoPauloCalendarDate(date: Date): readonly [number, number, number] {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: "year" | "month" | "day") => Number(parts.find((item) => item.type === type)?.value);
  return [part("year"), part("month"), part("day")];
}

/** True through the configured cutoff date, unless production has started. */
export function canChangeScheduledModel(input: DeliveryChangeInput): boolean {
  if (
    !Number.isInteger(input.cutoffDays) ||
    input.cutoffDays < 1 ||
    Number.isNaN(input.now.getTime()) ||
    Number.isNaN(input.plannedShippingAt.getTime())
  ) {
    throw new Error("tonart_delivery_cutoff_invalid");
  }
  if (input.productionStartedAt != null) return false;
  const status = input.status.toLowerCase();
  if (!CHANGEABLE_DELIVERY_STATES.has(status) || PRODUCTION_STARTED_STATES.has(status)) {
    return false;
  }
  // Shipping values are calendar dates; evaluate both ends on the business
  // calendar, independent of the customer's device timezone.
  const shippingYear = input.plannedShippingAt.getFullYear();
  const shippingMonth = input.plannedShippingAt.getMonth();
  const shippingDay = input.plannedShippingAt.getDate();
  const cutoff = new Date(Date.UTC(shippingYear, shippingMonth, shippingDay - input.cutoffDays));
  const [year, month, day] = saoPauloCalendarDate(input.now);
  return Date.UTC(year, month - 1, day) <= cutoff.getTime();
}
