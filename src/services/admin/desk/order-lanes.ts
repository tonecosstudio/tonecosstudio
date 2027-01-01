import type { ProductionStage } from "@/types/production";
import type { TonartExtraOrderSnapshot } from "@/services/commercial/tonart-extra-order";

export type DeskOrder = {
  id: string;
  userId: string;
  customerName: string | null;
  customerEmail: string;
  whatsapp: string | null;
  postalCode: string | null;
  createdAt: string;
  status: string;
  title: string;
  items: Array<{ slug: string; name: string; quantity: number }>;
  notes: string | null;
  scale: string;
  finishing: string;
  isPreorder: boolean;
  total: number | null;
  deposit: number | null;
  remaining: number | null;
  /** Quanto do total foi pago com Coins. */
  coinsUsed: number;
  /** Dinheiro que já voltou para o cliente. */
  refunded?: number;
  paymentStatus: string | null;
  readyForFinal: boolean;
  voucher: { type: "deposit" | "final" | "full"; path: string | null } | null;
  voucherRejection: string | null;
  /** Os dados para pagar a cobrança atual já foram enviados. */
  chargeSent: boolean;
  /** O cliente já consegue pagar pelo site, sem a equipe mandar nada. */
  payOnline: boolean;
  responseMessage: string | null;
  offer: TonartExtraOrderSnapshot | null;
  shipping: number | null;
  canCancel: boolean;
  stage: ProductionStage | null;
  trackingCode: string | null;
  trackingCarrier: string | null;
};

/** Onde o pedido está parado, na ordem em que ele anda. */
export const LANES = {
  answer: {
    label: "Responder",
    hint: "Dar valor e prazo",
    yours: true,
    rank: "A",
  },
  payment: {
    label: "Aguardando pagamento",
    hint: "Enviar o Pix e esperar o comprovante",
    yours: false,
    rank: "E",
  },
  review: {
    label: "Conferir comprovante",
    hint: "O cliente já enviou",
    yours: true,
    rank: "S",
  },
  production: {
    label: "Em produção",
    hint: "Atualizar a etapa",
    yours: true,
    rank: "C",
  },
  balance: {
    label: "Cobrar restante",
    hint: "Peça pronta, falta o saldo",
    yours: false,
    rank: "B",
  },
  ship: { label: "Enviar", hint: "Pago por inteiro", yours: true, rank: "D" },
  transit: {
    label: "A caminho",
    hint: "Marcar quando chegar",
    yours: false,
    rank: "C",
  },
  done: { label: "Entregues", hint: "Concluídos", yours: false, rank: "E" },
  closed: { label: "Encerrados", hint: "Arquivados", yours: false, rank: "E" },
} as const;
export type Lane = keyof typeof LANES;
/** O mesmo nome, no singular, para um pedido só. */
export const laneTag = (lane: Lane) =>
  lane === "done"
    ? "Entregue"
    : lane === "closed"
      ? "Encerrado"
      : LANES[lane].label;
export const BOARD: readonly Lane[] = [
  "answer",
  "payment",
  "review",
  "production",
  "balance",
  "ship",
  "transit",
  "done",
];

export function laneOf(order: DeskOrder): Lane {
  if (order.status === "archived") return "closed";
  if (order.status !== "answered") return "answer";
  if (order.stage === "delivered") return "done";
  if (order.stage === "shipped") return "transit";
  switch (order.paymentStatus) {
    case "under_review":
      return "review";
    case "deposit_paid":
      return order.readyForFinal ? "balance" : "production";
    case "fully_paid":
      // Na pré-venda o saldo só é pago com a peça pronta.
      return order.isPreorder || order.stage === "ready_to_ship"
        ? "ship"
        : "production";
    default:
      return "payment";
  }
}

export type Charge = {
  type: "deposit" | "final" | "full";
  amount: number | null;
};

/** O que pode ser cobrado agora, com o valor oficial gravado no pedido. */
export function chargeOf(order: DeskOrder): Charge {
  if (!order.isPreorder)
    return { type: "full", amount: order.remaining ?? order.total };
  const final = order.readyForFinal || order.voucher?.type === "final";
  return final
    ? { type: "final", amount: order.remaining }
    : { type: "deposit", amount: order.deposit };
}

/** Só dinheiro: Coins usados não entram no que foi recebido nem no cashback. */
export function paidOf(order: DeskOrder): number {
  if (order.paymentStatus === "refunded") return 0;
  const back = order.refunded ?? 0;
  if (order.paymentStatus === "fully_paid")
    return Math.max(0, (order.total ?? 0) - order.coinsUsed - back);
  const depositIn =
    order.paymentStatus === "deposit_paid" ||
    (order.paymentStatus === "under_review" && order.voucher?.type === "final");
  return depositIn && order.isPreorder
    ? Math.max(0, (order.deposit ?? 0) - back)
    : 0;
}

/** Aceita 1234, 1234.56, 1.234,56 e 1234,56; o resto é inválido. */
export function parseMoney(input: string): number | null {
  const raw = input.replace(/^\s*R\$\s*/, "").trim();
  const br = /^(?:[1-9]\d{0,2}(?:\.\d{3})+|0|[1-9]\d*)(?:,\d{1,2})?$/;
  const plain = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;
  if (br.test(raw)) return Number(raw.replace(/\./g, "").replace(",", "."));
  return plain.test(raw) ? Number(raw) : null;
}
export const discounted = (list: number, percent: number) =>
  Number(
    (
      list -
      Math.round(((list * percent) / 100 + Number.EPSILON) * 100) / 100
    ).toFixed(2),
  );

export const STAGES: ReadonlyArray<{ id: ProductionStage; label: string }> = [
  { id: "payment_confirmed", label: "Na fila" },
  { id: "model_preparation", label: "Preparação" },
  { id: "printing", label: "Impressão" },
  { id: "post_processing", label: "Limpeza" },
  { id: "painting", label: "Pintura" },
  { id: "quality_check", label: "Revisão" },
  { id: "packaging", label: "Embalagem" },
  { id: "ready_to_ship", label: "Pronta" },
  { id: "shipped", label: "Enviada" },
  { id: "delivered", label: "Entregue" },
];

/** Mensagem pronta para o WhatsApp, conforme o momento do pedido. */
export function noticeFor(order: DeskOrder, link: string): string {
  const name = order.customerName?.split(" ")[0];
  const charge = chargeOf(order);
  const money = (value: number | null) =>
    value === null
      ? ""
      : value
          .toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
          .replace(/\u00a0/g, " ");
  const text: Record<Lane, string> = {
    answer: `recebemos seu pedido de ${order.title}. Já estamos calculando valor e prazo.`,
    payment: `o orçamento de ${order.title} está pronto: ${money(order.total)}. ${charge.type === "deposit" ? `Para reservar, a entrada é de ${money(charge.amount)}.` : ""} Está tudo na sua conta: ${link}`,
    review: `recebemos o comprovante de ${order.title} e já estamos conferindo.`,
    production: `sua peça ${order.title} está em produção. Etapa atual: ${(STAGES.find((item) => item.id === order.stage)?.label ?? "Na fila").toLowerCase()}. Acompanhe por aqui: ${link}`,
    balance: `sua peça ${order.title} ficou pronta! Falta o restante de ${money(order.remaining)} para enviarmos. Os dados estão na sua conta: ${link}`,
    ship: `sua peça ${order.title} está paga e vai ser enviada em breve.`,
    transit: `sua peça ${order.title} está a caminho.${order.trackingCode ? ` Rastreio: ${order.trackingCode}.` : ""}`,
    done: `sua peça ${order.title} foi entregue! Manda uma foto dela na sua estante?`,
    closed: `seu pedido de ${order.title} foi encerrado. Se quiser retomar, é só chamar.`,
  };
  return `Oi${name ? `, ${name}` : ""}! Aqui é da TONART Studio: ${text[laneOf(order)]}`.replace(
    / {2,}/g,
    " ",
  );
}
export const whatsappLink = (phone: string, text: string) => {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}?text=${encodeURIComponent(text)}`;
};
