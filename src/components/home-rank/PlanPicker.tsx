import {
  collectionPayment,
  enabledPaymentModes,
  type CollectionPaymentMode,
  type CollectionPaymentRules,
} from "@/services/collector/collection-payment";
import type { CollectionOffer } from "@/services/collections/collection-calendar";
import { CardPrice } from "./CardPrice";
import { formatMoney, pieceLabel } from "./ranks";

const MODE_LABELS: Record<CollectionPaymentMode, string> = {
  monthly: "Por mês",
  full: "De uma vez",
};

/** Escolha do plano e da forma de pagamento, igual em todas as páginas. */
export function PlanPicker({
  collection,
  size,
  plans,
  selected,
  onSelect,
  mode,
  onModeChange,
  payment,
}: {
  collection: string;
  /** Quantas peças a coleção tem ao todo. */
  size: number;
  plans: readonly CollectionOffer[];
  selected: number;
  onSelect: (pieces: number) => void;
  mode: CollectionPaymentMode;
  onModeChange: (mode: CollectionPaymentMode) => void;
  payment: CollectionPaymentRules;
}) {
  const modes = enabledPaymentModes(payment);
  const chosen = plans.find((plan) => plan.pieces === selected);
  return (
    <>
      {modes.length > 1 && (
        <div className="hr-modes" role="group" aria-label="Forma de pagamento">
          {modes.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === mode}
              onClick={() => onModeChange(item)}
            >
              {MODE_LABELS[item]}
              {item === "full" && payment.fullDiscountPercent > 0
                ? `, ${payment.fullDiscountPercent}% a menos`
                : ""}
            </button>
          ))}
        </div>
      )}
      <div
        className="hr-plans"
        role="group"
        aria-label={`Planos da coleção ${collection}`}
      >
        {plans.map((plan) => {
          const cost = collectionPayment(plan, mode, payment);
          return (
            <button
              key={plan.pieces}
              type="button"
              aria-pressed={plan.pieces === selected}
              onClick={() => onSelect(plan.pieces)}
            >
              <strong>
                {plan.pieces === size
                  ? `Completa, ${pieceLabel(plan.pieces)}`
                  : pieceLabel(plan.pieces)}
              </strong>
              <span>
                {mode === "monthly"
                  ? `${formatMoney(cost.total)} no total`
                  : `${formatMoney(cost.total / plan.pieces)} cada`}
              </span>
              <b>
                {mode === "monthly"
                  ? `${cost.installments}x ${formatMoney(cost.installment)}`
                  : formatMoney(cost.total)}
              </b>
            </button>
          );
        })}
      </div>
      <p className="hr-plans-note">
        Preços no Pix. O frete é confirmado antes de você pagar.
      </p>
      {chosen && (
        <CardPrice price={collectionPayment(chosen, "full", payment).total} />
      )}
    </>
  );
}

/** Se o admin desligar a forma escolhida, vale a que sobrou. */
export function usableMode(
  mode: CollectionPaymentMode,
  payment: CollectionPaymentRules,
): CollectionPaymentMode {
  const modes = enabledPaymentModes(payment);
  return modes.includes(mode) ? mode : modes[0];
}
