import { supabase } from "@/integrations/supabase/client";
import { log } from "@/lib/logger";
import { callAuthenticatedEdgeFunctionData } from "@/services/supabase/edge-function-client";
import {
  CARD_PRESETS,
  cardOptions,
  EMPTY_CARD_RULES,
} from "@/services/pricing/card-price";

/**
 * Pagamento pelo site (Stripe). Valor, taxa e etapa vêm prontos do banco; aqui
 * só se escolhe o meio e abre a página de pagamento da Stripe.
 */
export type OnlineMethod = "card" | "pix";
export type OnlineOptions = {
  test: boolean;
  type: "deposit" | "final" | "full";
  amount: number;
  /** Quanto o cliente paga em cada meio; `null` quando não está disponível. */
  card: number | null;
  pix: number | null;
};
export type OnlineStatus =
  | "paid"
  | "attention"
  | "processing"
  | "open"
  | "expired"
  | "unknown";
export type OnlinePaymentRow = {
  id: string;
  quoteId: string;
  type: OnlineOptions["type"];
  method: OnlineMethod;
  charged: number;
  /** Quanto já voltou para o cliente. */
  refunded?: number;
  status: "paid" | "attention";
  test: boolean;
  problem: string | null;
  createdAt: string;
  title: string;
};
export type OnlineSettings = {
  mode: "off" | "test" | "live";
  card: boolean;
  pix: boolean;
  cardRate: boolean;
  payments: OnlinePaymentRow[];
};

export type OrderRefund = {
  id: string;
  /** `dispute`: o cliente pediu o dinheiro ao banco. */
  kind: "refund" | "dispute";
  method: OnlineMethod | "manual";
  amount: number;
  status: "pending" | "succeeded" | "failed";
  note: string | null;
  createdAt: string;
};

type RpcClient = {
  rpc(
    name: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
};
async function rpc<T>(name: string, args?: Record<string, unknown>) {
  const { data, error } = await (supabase as unknown as RpcClient).rpc(
    name,
    args,
  );
  if (error) throw new Error(error.message);
  return data as T;
}
const call = <T>(body: Record<string, unknown>) =>
  callAuthenticatedEdgeFunctionData<T>(
    "tonart-payments",
    body,
    "PAYMENT_FAILED",
  );

/** `null` quando não dá para pagar pelo site agora. */
export const loadOnlineOptions = (quoteId: string) =>
  rpc<OnlineOptions | null>("online_payment_options", { p_quote_id: quoteId });

export const startOnlinePayment = (quoteId: string, method: OnlineMethod) =>
  call<{ url?: string; status?: OnlineStatus }>({
    action: "pay",
    quoteId,
    method,
  });

/** Cobrança de uma coleção, vista da conta do cliente. */
export type CollectionPlanView = {
  /** `due`: dá para pagar agora. `late`: a Stripe não conseguiu cobrar. */
  state: "due" | "active" | "late";
  /** Cobrança mensal automática; `false` é pagamento único. */
  recurring: boolean;
  installments: number;
  /** Parcelas que ainda faltam. */
  left: number;
  test?: boolean;
  card?: number | null;
  pix?: number | null;
  method?: OnlineMethod;
  charged?: number;
};
export const startCollectionPayment = (
  subscriptionId: string,
  method: OnlineMethod,
) =>
  call<{ url?: string; status?: OnlineStatus }>({
    action: "pay-collection",
    subscriptionId,
    method,
  });
/** Para a cobrança e tira as peças que ainda não foram pagas. */
export const cancelCollectionPlan = (subscriptionId: string) =>
  call<{ removed: number }>({ action: "cancel-collection", subscriptionId });
/** Página da Stripe para trocar o cartão ou pagar a parcela que falhou. */
export const openCollectionPortal = (subscriptionId: string) =>
  call<{ url: string }>({ action: "collection-portal", subscriptionId });

export const confirmOnlinePayment = async (sessionId: string) =>
  (await call<{ status: OnlineStatus }>({ action: "confirm", sessionId }))
    .status;

export const loadOrderRefunds = (quoteId: string) =>
  rpc<OrderRefund[]>("order_refunds", { p_quote_id: quoteId });

/** Só registra uma devolução que a equipe já fez fora da Stripe. */
export const registerRefund = (quoteId: string, amount: number, note: string) =>
  rpc<null>("admin_register_refund", {
    p_quote_id: quoteId,
    p_amount: amount,
    p_note: note,
  });

export const loadOnlineSettings = () =>
  rpc<OnlineSettings>("admin_online_payments");

/** Se a leitura falhar, o painel segue como se o cliente ainda dependesse do Pix manual. */
export async function onlinePaymentsLive(): Promise<boolean> {
  try {
    return (await loadOnlineSettings()).mode === "live";
  } catch (error) {
    log.warn("Pagamento pelo site: não deu para ler o estado", { error });
    return false;
  }
}

export const turnOnlinePayments = (on: boolean, live = false) =>
  call<Pick<OnlineSettings, "mode" | "card" | "pix">>({
    action: on ? "on" : "off",
    live,
  });

/** Só para a prévia local. */
export function exampleOnlineOptions(
  type: OnlineOptions["type"],
  amount: number,
): OnlineOptions {
  const stripe = CARD_PRESETS.find((preset) => preset.name === "Stripe");
  const [card] = cardOptions(amount, { ...EMPTY_CARD_RULES, ...stripe });
  return { test: false, type, amount, card: card.total, pix: amount };
}

const MESSAGES: Record<string, string> = {
  PAYMENT_PENDING:
    "Já existe um pagamento em andamento. Conclua por ele ou tente de novo em 30 minutos.",
  PAYMENT_NOT_DUE:
    "Não há nada a pagar agora. Atualize a página para ver como está.",
  PAYMENT_METHOD_OFF:
    "Essa forma de pagamento não está disponível agora. Atualize a página.",
  PAYMENT_NOT_FOUND: "Esse pedido não está na sua conta.",
  PAYMENT_ACCOUNT_NOT_READY:
    "A Stripe ainda não liberou sua conta para receber. Termine o cadastro lá e tente de novo.",
  CARD_RATE_MISSING:
    "Falta a taxa do cartão à vista. Salve em Calculadora e tente de novo.",
  STRIPE_KEY_MISSING: "A chave da Stripe ainda não foi colada no Supabase.",
  STRIPE_KEY_INVALID:
    "A chave da Stripe não parece certa. Ela começa com sk_ ou rk_.",
  STRIPE_UNAVAILABLE:
    "A página de pagamento não abriu. Nada foi cobrado. Tente de novo em instantes.",
};
export const onlinePaymentErrorText = (error: unknown): string =>
  MESSAGES[error instanceof Error ? error.message : ""] ??
  "Não deu para concluir. Verifique sua conexão e tente de novo.";
