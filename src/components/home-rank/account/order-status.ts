import type { RealTonecosAccountOrder } from "@/services/account/tonart-real-account";
import type { ProductionStage } from "@/types/production";

/** Etapas que o cliente acompanha; várias etapas internas caem na mesma. */
export const ORDER_STEPS = [
  "Confirmado",
  "Preparação",
  "Impressão",
  "Pintura",
  "Revisão",
  "Envio",
  "Entregue",
] as const;

const STEP_OF: Record<ProductionStage, number> = {
  awaiting_payment: -1,
  payment_confirmed: 0,
  awaiting_choice: 0,
  model_preparation: 1,
  printing: 2,
  post_processing: 3,
  painting: 3,
  quality_check: 4,
  packaging: 4,
  ready_to_ship: 4,
  shipped: 5,
  delivered: 6,
};
const STEP_TEXT = [
  "Pagamento confirmado. Sua peça entrou na fila.",
  "Estamos preparando o modelo da sua peça.",
  "Sua peça está sendo impressa.",
  "Sua peça está recebendo a pintura à mão.",
  "Última conferência antes de embalar.",
  "Sua peça está a caminho.",
  "Peça entregue.",
];

export type OrderView = {
  /** Índice em ORDER_STEPS, ou `null` antes da produção. */
  step: number | null;
  label: string;
  text: string;
  /** O pedido está parado esperando o cliente. */
  waitingCustomer: boolean;
  done: boolean;
};

export function orderView(order: RealTonecosAccountOrder): OrderView {
  if (order.paymentStatus === "refunded" && order.status === "archived")
    return {
      step: null,
      label: "Devolvido",
      text: "Devolvemos o pagamento e encerramos este pedido.",
      waitingCustomer: false,
      done: true,
    };
  const step = order.currentStage ? STEP_OF[order.currentStage] : -1;
  if (step >= 0) {
    return {
      step,
      label: ORDER_STEPS[step],
      text: STEP_TEXT[step],
      waitingCustomer: false,
      done: step === ORDER_STEPS.length - 1,
    };
  }
  const before = (
    label: string,
    text: string,
    waitingCustomer = false,
    done = false,
  ) => ({
    step: null,
    label,
    text,
    waitingCustomer,
    done,
  });
  if (order.status === "archived")
    return before("Encerrado", "Este pedido foi encerrado.", false, true);
  if (order.paymentStatus === "under_review")
    return before("Conferindo pagamento", "Seu comprovante está com a equipe.");
  if (
    order.paymentStatus === "deposit_paid" ||
    order.paymentStatus === "fully_paid"
  )
    return before(
      "Na fila",
      "Pagamento confirmado. A produção começa em breve.",
    );
  if (order.status === "answered")
    return before(
      "Orçamento pronto",
      "O valor já saiu. Confira para reservar sua vaga na produção.",
      true,
    );
  return before("Em análise", "Estamos calculando valor e prazo.");
}

/** Primeiro o que espera o cliente, depois o que está mais perto de chegar. */
export const sortOrders = (orders: readonly RealTonecosAccountOrder[]) =>
  [...orders].sort((a, b) => {
    const [x, y] = [orderView(a), orderView(b)];
    return (
      Number(y.waitingCustomer) - Number(x.waitingCustomer) ||
      (y.step ?? -1) - (x.step ?? -1)
    );
  });
