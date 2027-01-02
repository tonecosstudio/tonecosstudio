/**
 * Conta real do cliente, lida só dos serviços da própria conta: perfil,
 * Coins e pedidos avulsos. A etapa de produção e o rastreio entram em
 * `useAccountData`, pela leitura `getMyOrderProgress`. As peças de coleção têm
 * leitura própria (`getMyCollections`) e não aparecem como pedido.
 */

import {
  getMyTonecosProfile,
  getTonecosCurrentUser,
} from "@/services/customer/tonecos-account-service";
import {
  getMyTonecosCoinBalance,
  listMyTonecosCoinEntries,
  type TonecosCoinEntry,
} from "@/services/coins/tonecos-coins-service";
import {
  loadMyCatalogQuotePage,
  type CustomerCatalogQuote,
} from "@/services/customer/catalog-quote-service";
import { loadPieceNames, nameFromSlug } from "@/services/quotes/order-pieces";
import type { ProductionStage } from "@/types/production";

export type RealTonecosAccountOrder = {
  id: string;
  createdAt: string;
  status: string;
  /** Peças do pedido, com o nome do catálogo ou, sem ele, o do endereço. */
  items: { slug: string; name: string; quantity: number }[];
  /** As peças em uma linha (`nome ×quantidade`). */
  modelSummary: string;
  quotedAmount: number | null;
  depositAmount: number | null;
  remainingAmount: number | null;
  paymentStatus: string | null;
  /** Etapa informada no painel; `null` = ainda sem etapa. */
  currentStage: ProductionStage | null;
  /** Código de rastreio do envio; `null` = ainda não enviado/sem código. */
  trackingCode: string | null;
  /** Transportadora do envio; `null` = a confirmar. */
  trackingCarrier: string | null;
};

export type RealTonecosAccount = {
  displayName: string | null;
  email: string | null;
  coinsBalance: number;
  coinsTotalEarned: number;
  coinsTotalSpent: number;
  /** Bônus vencidos e não usados (0 enquanto a migration de validade não é aplicada). */
  coinsTotalExpired: number;
  /** Próximo vencimento entre os bônus com saldo; `null` = nenhum. */
  coinsNextExpiryAt: string | null;
  coinEntries: TonecosCoinEntry[];
  orders: RealTonecosAccountOrder[];
  /** Heurística declarada: lote inicial cheio (20) = pode haver mais movimentações; o serviço de Coins não expõe total. */
  coinEntriesHasMore: boolean;
};

/** Pedidos mais recentes da conta (o máximo por leitura) e movimentos de Coins. */
const QUOTE_PAGE_SIZE = 50;
const COIN_ENTRIES_PAGE_SIZE = 20;

export type RealTonecosAccountResult =
  | { status: "real"; account: RealTonecosAccount }
  | { status: "logged-out" }
  | { status: "unavailable" }
  | { status: "error" };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isCommercialDisabled(error: unknown): boolean {
  return errorMessage(error).includes("tonecos_commercial_mvp_disabled");
}

function isLoginRequired(error: unknown): boolean {
  return errorMessage(error).includes("tonecos_login_required");
}

export function toRealOrder(
  quote: CustomerCatalogQuote,
  modelNames: ReadonlyMap<string, string> = new Map(),
): RealTonecosAccountOrder {
  const items = quote.items.map((item) => ({
    ...item,
    name: modelNames.get(item.slug) ?? nameFromSlug(item.slug),
  }));
  return {
    id: quote.id,
    createdAt: quote.createdAt,
    status: quote.status,
    items,
    modelSummary: items
      .map(({ name, quantity }) =>
        quantity > 1 ? `${name} ×${quantity}` : name,
      )
      .join(", "),
    quotedAmount: quote.quotedAmount,
    depositAmount: quote.depositAmount,
    remainingAmount: quote.remainingAmount,
    paymentStatus: quote.paymentStatus,
    currentStage: null,
    trackingCode: null,
    trackingCarrier: null,
  };
}

/**
 * Carrega a conta real do cliente logado. Nunca rejeita por estado
 * esperado (`logged-out`, `unavailable` e `error` são resultados, não
 * exceções) — o chamador decide o que mostrar em cada estado.
 */
export async function loadRealTonecosAccount(): Promise<RealTonecosAccountResult> {
  let user: { id: string; email: string | null } | null;
  try {
    user = await getTonecosCurrentUser();
  } catch (error) {
    if (isCommercialDisabled(error)) return { status: "unavailable" };
    if (isLoginRequired(error)) return { status: "logged-out" };
    return { status: "error" };
  }
  if (!user) return { status: "logged-out" };

  try {
    const [profile, balance, entries, quotes] = await Promise.all([
      getMyTonecosProfile(),
      getMyTonecosCoinBalance(),
      listMyTonecosCoinEntries(COIN_ENTRIES_PAGE_SIZE),
      loadMyCatalogQuotePage(user.id, { limit: QUOTE_PAGE_SIZE }),
    ]);
    const modelNames = await loadPieceNames(
      quotes.rows.flatMap((quote) => quote.items.map((item) => item.slug)),
    );
    return {
      status: "real",
      account: {
        displayName: profile.full_name?.trim()
          ? profile.full_name
          : (user.email ?? null),
        email: profile.email ?? user.email,
        coinsBalance: balance.balance,
        coinsTotalEarned: balance.totalEarned,
        coinsTotalSpent: balance.totalSpent,
        coinsTotalExpired: balance.totalExpired,
        coinsNextExpiryAt: balance.nextExpiryAt,
        coinEntries: entries,
        orders: quotes.rows.map((quote) => toRealOrder(quote, modelNames)),
        coinEntriesHasMore: entries.length === COIN_ENTRIES_PAGE_SIZE,
      },
    };
  } catch {
    return { status: "error" };
  }
}
