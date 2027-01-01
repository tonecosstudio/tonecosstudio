import { supabase } from "@/integrations/supabase/client";
import { assertTonecosCommercialEnabled } from "@/config/tonecos-commercial-authority";
import {
  answerCatalogQuoteRequest,
  answerTonartExtraOrder,
  cancelAdminTonartExtraOrder,
  changeCatalogQuoteStatus,
  loadAdminCatalogQuotePage,
  type AdminCatalogQuote,
} from "@/services/admin/config/catalog-quote-admin-service";
import {
  registerAdminPreorderManualPayment,
  rejectAdminPreorderVoucher,
  releaseAdminPreorderFinalPayment,
} from "@/services/admin/payments/admin-preorders-service";
import { createStorageSignedUrl } from "@/services/supabase/storage-client";
import { requireTonecosAdminAccess } from "@/services/auth/tonecos-admin-access";
import { sendPaymentLink } from "@/services/admin/payments/send-payment-link-service";
import type { TonartAdminCoinEntry } from "@/services/admin/overview/tonart-admin-workspace-service";
import {
  creditTonecosCoins,
  reverseTonecosCoinEntry,
} from "@/services/coins/tonecos-coins-service";
import {
  addExampleCoins,
  exampleCoinsUsed,
  patchExampleOrder,
  setExampleCoinsUsed,
} from "@/services/collector/account-example";
import {
  addExamplePiece,
  getMyCollectorCard,
  type CollectorPiece,
  type OrderProgress,
} from "@/services/collector/collector-service";
import { loadPieceNames, nameFromSlug } from "@/services/quotes/order-pieces";
import {
  depositForPrice,
  fetchDepositTiers,
  standardDepositTiers,
} from "@/services/pricing/deposit-tiers";
import type { ProductionStage } from "@/types/production";
import { deskExample } from "./desk-example";
import { onlinePaymentsLive } from "@/services/payments/online-payment-service";
import { isDeskExample } from "./example-mode";
import { chargeOf, discounted, type DeskOrder } from "./order-lanes";

/**
 * Painel do admin. Junta os serviços que já existiam (orçamentos, entradas,
 * comprovantes, Coins) e as funções novas de etapa e catálogo. Não grava
 * nada direto: toda escrita passa pelas RPCs, que conferem o administrador.
 */
const PAGE = 100;
/** Os pedidos mais novos; além disso, a busca por número continua valendo. */
const MAX_PAGES = 5;

type RpcClient = {
  rpc(
    name: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{
    data: unknown;
    error: { message: string; code?: string } | null;
  }>;
};
export async function deskRpc<T>(
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  assertTonecosCommercialEnabled();
  const { data, error } = await (supabase as unknown as RpcClient).rpc(
    name,
    args,
  );
  if (error)
    throw new Error(
      error.code === "PGRST202" ? "DESK_MIGRATION_MISSING" : error.message,
    );
  return data as T;
}

type PaymentRow = {
  id: string;
  payment_status: string | null;
  ready_for_final_payment: boolean | null;
  payment_voucher_path: string | null;
  payment_voucher_type: "deposit" | "final" | "full" | null;
  payment_voucher_rejection_reason: string | null;
  payment_link_sent_at: string | null;
  final_payment_notified_at: string | null;
  refunded_amount: number;
};
type QuoteReader = {
  from(table: "quotes"): {
    select(columns: string): {
      in(
        column: "id",
        ids: string[],
      ): PromiseLike<{
        data: PaymentRow[] | null;
        error: { message: string } | null;
      }>;
    };
  };
};
/** Situação de pagamento, que a leitura de orçamentos não traz. */
async function loadPayments(ids: string[]): Promise<PaymentRow[]> {
  if (ids.length === 0) return [];
  await requireTonecosAdminAccess();
  const { data, error } = await (supabase as unknown as QuoteReader)
    .from("quotes")
    .select(
      "id,payment_status,ready_for_final_payment,payment_voucher_path,payment_voucher_type,payment_voucher_rejection_reason,payment_link_sent_at,final_payment_notified_at,refunded_amount",
    )
    .in("id", ids);
  if (error) throw new Error(error.message);
  return data ?? [];
}

type CoinPaymentReader = {
  from(table: "quote_payments"): {
    select(columns: string): {
      eq(
        column: "payment_type" | "status",
        value: string,
      ): ReturnType<ReturnType<CoinPaymentReader["from"]>["select"]>;
      in(
        column: "quote_id",
        ids: string[],
      ): PromiseLike<{
        data: Array<{ quote_id: string; amount: number }> | null;
        error: { message: string } | null;
      }>;
    };
  };
};
/** Coins que os clientes usaram em cada pedido. */
async function loadCoinsUsed(ids: string[]): Promise<Map<string, number>> {
  const used = new Map<string, number>();
  if (ids.length === 0) return used;
  const { data, error } = await (supabase as unknown as CoinPaymentReader)
    .from("quote_payments")
    .select("quote_id,amount")
    .eq("payment_type", "coins")
    .eq("status", "completed")
    .in("quote_id", ids);
  if (error) throw new Error(error.message);
  for (const row of data ?? [])
    used.set(row.quote_id, (used.get(row.quote_id) ?? 0) + Number(row.amount));
  return used;
}

export async function loadDesk(): Promise<DeskOrder[]> {
  if (isDeskExample()) {
    return structuredClone(deskExample().orders).map((order) => {
      const coinsUsed = exampleCoinsUsed(order.id);
      return {
        ...order,
        coinsUsed,
        remaining:
          order.remaining === null ? null : order.remaining - coinsUsed,
      };
    });
  }
  const quotes: AdminCatalogQuote[] = [];
  const payments: PaymentRow[] = [];
  const coinsUsed = new Map<string, number>();
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await loadAdminCatalogQuotePage({
      limit: PAGE,
      offset: page * PAGE,
    });
    quotes.push(...result.rows);
    const ids = result.rows.map((row) => row.id);
    const [paid, used] = await Promise.all([
      loadPayments(ids),
      loadCoinsUsed(ids),
    ]);
    payments.push(...paid);
    used.forEach((amount, id) => coinsUsed.set(id, amount));
    if (quotes.length >= result.total || result.rows.length === 0) break;
  }
  // Sem a tabela de etapas no banco, o painel segue sem elas.
  const progress = await deskRpc<OrderProgress[]>("admin_order_progress").catch(
    () => [] as OrderProgress[],
  );
  const payOnline = await onlinePaymentsLive();
  const paymentOf = new Map(payments.map((item) => [item.id, item]));
  const progressOf = new Map(progress.map((item) => [item.quoteId, item]));
  // Pedidos encerrados não gastam consulta: ficam com o nome tirado do endereço.
  const names = await loadPieceNames(
    quotes
      .filter((quote) => quote.status !== "archived")
      .flatMap((quote) => quote.items.map((item) => item.slug)),
  );
  return quotes.map((quote) => {
    const items = quote.items.map((item) => ({
      ...item,
      name: names.get(item.slug) ?? nameFromSlug(item.slug),
    }));
    const payment = paymentOf.get(quote.id);
    const own = progressOf.get(quote.id);
    return {
      id: quote.id,
      userId: quote.userId,
      customerName: quote.customerName,
      customerEmail: quote.customerEmail,
      whatsapp: quote.whatsapp,
      postalCode: quote.postalCode,
      createdAt: quote.createdAt,
      status: quote.status,
      title: items.map((item) => item.name).join(", "),
      items,
      notes: quote.notes,
      scale: quote.scale,
      finishing: quote.finishing,
      isPreorder: quote.isPreorder,
      total: quote.quotedAmount,
      deposit: quote.depositAmount,
      remaining: quote.remainingAmount,
      coinsUsed: coinsUsed.get(quote.id) ?? 0,
      refunded: Number(payment?.refunded_amount ?? 0),
      paymentStatus: payment?.payment_status ?? null,
      readyForFinal: payment?.ready_for_final_payment ?? false,
      voucher: payment?.payment_voucher_type
        ? {
            type: payment.payment_voucher_type,
            path: payment.payment_voucher_path,
          }
        : null,
      voucherRejection: payment?.payment_voucher_rejection_reason ?? null,
      chargeSent:
        payOnline ||
        (Boolean(payment?.payment_link_sent_at) &&
          (!payment?.ready_for_final_payment ||
            Date.parse(payment.payment_link_sent_at ?? "") >=
              Date.parse(payment.final_payment_notified_at ?? ""))),
      payOnline,
      responseMessage: quote.responseMessage,
      offer: quote.commercialOfferSnapshot,
      shipping: quote.commercialShippingAmountBrl,
      canCancel: quote.canCancelExtraOrder,
      stage: own?.stage ?? null,
      trackingCode: own?.trackingCode ?? null,
      trackingCarrier: own?.trackingCarrier ?? null,
    };
  });
}

/** Muda o pedido de exemplo e, se for da Marina, a conta de exemplo dela. */
function patchExample(id: string, patch: Partial<DeskOrder>) {
  const order = deskExample().orders.find((item) => item.id === id);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  Object.assign(order, patch);
  patchExampleOrder(id, {
    status: order.status as "pending" | "reviewing" | "answered" | "archived",
    quotedAmount: order.total,
    depositAmount: order.deposit,
    remainingAmount:
      order.paymentStatus === "fully_paid"
        ? 0
        : order.remaining === null
          ? null
          : order.remaining - exampleCoinsUsed(id),
    paymentStatus: order.paymentStatus as never,
    currentStage: order.stage,
    trackingCode: order.trackingCode,
    trackingCarrier: order.trackingCarrier,
  });
  return order;
}

/** Entrada que o total gera pelas faixas em vigor; `null` se não der para ler. */
export async function depositFor(total: number): Promise<number | null> {
  try {
    return depositForPrice(
      total,
      isDeskExample() ? standardDepositTiers() : await fetchDepositTiers(),
    );
  } catch {
    return null;
  }
}

export async function answerOrder(
  order: DeskOrder,
  input: { list: number; discount: number; message: string },
) {
  if (isDeskExample()) {
    const total = discounted(input.list, input.discount);
    const deposit = await depositFor(total);
    patchExample(order.id, {
      status: "answered",
      total,
      deposit,
      remaining: total - (deposit ?? 0),
      paymentStatus: "pending",
      responseMessage: input.message,
    });
    return;
  }
  if (order.offer)
    await answerTonartExtraOrder(order.id, input.list, input.message);
  else
    await answerCatalogQuoteRequest(
      order.id,
      input.list,
      input.message,
      input.discount,
    );
}

export async function archiveOrder(order: DeskOrder, reason: string) {
  if (isDeskExample()) {
    setExampleCoinsUsed(order.id, 0);
    patchExample(order.id, { status: "archived" });
  } else if (order.canCancel)
    await cancelAdminTonartExtraOrder(order.id, reason);
  else await changeCatalogQuoteStatus(order.id, "archived");
}

export async function sendCharge(
  order: DeskOrder,
  input: { pixKey: string; link: string; instructions: string },
) {
  const charge = chargeOf(order);
  if (charge.amount === null) throw new Error("ORDER_NOT_PAID");
  if (isDeskExample()) {
    patchExample(order.id, { voucherRejection: null, chargeSent: true });
    return;
  }
  await sendPaymentLink({
    quoteId: order.id,
    amount: charge.amount,
    paymentType: charge.type,
    paymentLink: input.link,
    pixKey: input.pixKey,
    instructions: input.instructions,
  });
}

/** Confirma o pagamento devido agora, com ou sem comprovante. */
export async function confirmPayment(order: DeskOrder) {
  const charge =
    order.voucher && order.paymentStatus === "under_review"
      ? { ...chargeOf(order), type: order.voucher.type }
      : chargeOf(order);
  const amount =
    charge.type === "deposit"
      ? order.deposit
      : charge.type === "final"
        ? order.remaining
        : (order.remaining ?? order.total);
  if (amount === null) throw new Error("ORDER_NOT_PAID");
  if (isDeskExample()) {
    const deposit = charge.type === "deposit";
    patchExample(order.id, {
      paymentStatus: deposit ? "deposit_paid" : "fully_paid",
      readyForFinal: false,
      voucher: null,
      stage: order.stage ?? "payment_confirmed",
    });
    return;
  }
  await registerAdminPreorderManualPayment({
    quoteId: order.id,
    paymentType: charge.type,
    amount,
  });
}

/** Endereço temporário do comprovante, gerado só na hora de abrir. */
export async function openVoucher(order: DeskOrder): Promise<string> {
  if (!order.voucher?.path) throw new Error("VOUCHER_NOT_FOUND");
  const { data, error } = await createStorageSignedUrl(
    "payment-vouchers",
    order.voucher.path,
    60 * 10,
  );
  if (error || !data?.signedUrl) throw new Error("VOUCHER_NOT_FOUND");
  return data.signedUrl;
}

export async function rejectVoucher(order: DeskOrder, reason: string) {
  if (isDeskExample()) {
    patchExample(order.id, {
      paymentStatus:
        order.voucher?.type === "final" ? "deposit_paid" : "pending",
      voucher: null,
      voucherRejection: reason,
    });
    return;
  }
  await rejectAdminPreorderVoucher({
    quoteId: order.id,
    rejectionReason: reason,
  });
}

export async function releaseBalance(order: DeskOrder) {
  if (isDeskExample())
    patchExample(order.id, { readyForFinal: true, chargeSent: false });
  else await releaseAdminPreorderFinalPayment(order.id);
}

export async function setOrderStage(
  order: DeskOrder,
  stage: ProductionStage,
  tracking?: { code: string; carrier: string },
) {
  if (isDeskExample()) {
    const delivered = stage === "delivered" && order.stage !== "delivered";
    patchExample(order.id, {
      stage,
      ...(tracking?.code ? { trackingCode: tracking.code.toUpperCase() } : {}),
      ...(tracking?.carrier ? { trackingCarrier: tracking.carrier } : {}),
    });
    if (delivered && order.userId === "marina")
      addExamplePiece(order.title, order.total);
    return;
  }
  await deskRpc("admin_set_order_progress", {
    p_quote_id: order.id,
    p_stage: stage,
    p_tracking_code: tracking?.code || null,
    p_tracking_carrier: tracking?.carrier || null,
  });
}

/** Peças do cliente, para calcular o rank dele. */
export async function loadCustomerPieces(
  userId: string,
): Promise<CollectorPiece[]> {
  if (!isDeskExample())
    return deskRpc<CollectorPiece[]>("admin_customer_pieces", {
      p_user_id: userId,
    });
  if (userId === "marina") return (await getMyCollectorCard()).pieces;
  return deskExample().pieces.filter((piece) => piece.userId === userId);
}

/** `referenceKey` igual nunca credita duas vezes, mesmo se a rede cair no meio. */
export async function creditCoins(input: {
  userId: string;
  email: string;
  amount: number;
  reason: string;
  referenceKey: string;
}): Promise<{ repeated: boolean }> {
  if (isDeskExample()) {
    const { ledger } = deskExample();
    if (ledger.some((entry) => entry.id === input.referenceKey))
      return { repeated: true };
    ledger.unshift({
      id: input.referenceKey,
      userId: input.userId,
      userEmail: input.email,
      type: "admin_credit",
      delta: input.amount,
      reason: input.reason,
      createdAt: new Date().toISOString(),
      reversesEntryId: null,
    });
    const coins = deskExample().customers.find(
      (item) => item.id === input.userId,
    )?.coins;
    if (coins)
      Object.assign(coins, {
        balance: coins.balance + input.amount,
        earned: coins.earned + input.amount,
      });
    if (input.userId === "marina")
      addExampleCoins(input.amount, input.reason, "admin_credit");
    return { repeated: false };
  }
  const result = await creditTonecosCoins(input);
  return { repeated: result.idempotent };
}

/** Quanto o pedido devolve: só sobre o que entrou em dinheiro, sem frete. */
export const cashbackBase = (order: DeskOrder) =>
  Math.max(
    0,
    (order.total ?? 0) -
      (order.shipping ?? 0) -
      order.coinsUsed -
      (order.refunded ?? 0),
  );

/** O banco recalcula o valor, credita uma vez só e carimba os 12 meses de validade. */
export async function grantCashback(
  order: DeskOrder,
  percent: number,
): Promise<{ credited: number; repeated: boolean }> {
  if (!isDeskExample())
    return deskRpc("admin_grant_order_cashback", {
      p_quote_id: order.id,
      p_percent: percent,
    });
  const credited = Math.round((cashbackBase(order) * percent) / 100);
  const { repeated } = await creditCoins({
    userId: order.userId,
    email: order.customerEmail,
    amount: credited,
    reason: `Cashback do pedido ${order.id.slice(0, 8)}`,
    referenceKey: order.id,
  });
  return { credited, repeated };
}

export async function reverseCoins(
  entry: TonartAdminCoinEntry,
  reason: string,
) {
  if (isDeskExample()) {
    const example = deskExample();
    example.ledger.unshift({
      ...entry,
      id: `estorno-${example.nextId++}`,
      delta: -entry.delta,
      type: entry.delta > 0 ? "bonus_reversal" : "purchase_reversal",
      reason,
      createdAt: new Date().toISOString(),
      reversesEntryId: entry.id,
    });
    const coins = example.customers.find(
      (item) => item.id === entry.userId,
    )?.coins;
    if (coins) coins.balance -= entry.delta;
    if (entry.userId === "marina")
      addExampleCoins(
        -entry.delta,
        reason,
        entry.delta > 0 ? "bonus_reversal" : "purchase_reversal",
      );
    return;
  }
  await reverseTonecosCoinEntry({ entryId: entry.id, reason });
}
