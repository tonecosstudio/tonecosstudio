/**
 * Minha Conta (Nova Home) — conta REAL, lida dos serviços comerciais.
 *
 * Fontes reais já existentes no repo (nada novo no banco, nenhum SQL):
 * - identidade e perfil: `getTonecosCurrentUser` / `getMyTonecosProfile`
 *   (`tonecos-account-service`, tabela `profiles`, só a própria conta);
 * - Coins: `getMyTonecosCoinBalance` / `listMyTonecosCoinEntries`
 *   (`tonecos-coins-service`, razão do Coins, só a própria conta);
 * - validade dos bônus: `totalExpired` / `nextExpiryAt` do mesmo saldo
 *   (COINS-3; sem a migration aplicada, 0/null — nada é exibido);
 * - pedidos: `loadMyCatalogQuotePage` (`catalog-quote-service`, os
 *   orçamentos/pedidos do cliente, com valores só quando aprovados);
 * - peças recebidas: `getCustomerDashboardStats` (`profiles.pieces_owned`,
 *   opcional — se falhar, o nível fica "a confirmar", nunca inventado);
 * - etapa de produção e rastreio: `fetchCustomerOrderProgress` por
 *   pedido (fila de produção; sem linha na fila, a etapa fica
 *   desconhecida e o rastreio, ausente);
 * - nomes de exibição dos modelos: `getModel` do gateway público do
 *   catálogo (`catalog-gateway-provider`), best-effort por slug —
 *   sem nome resolvido (gateway não configurado, modelo fora do
 *   catálogo público ou em quarentena), o título mantém o slug.
 * - coleção Akatsuki: `listMyCollectionProgress` ("akatsuki")
 *   (`collection-progress-service`, entregas com `status = 'delivered'`
 *   no plano e no avulso; sem coleção configurada no admin, fica
 *   "a confirmar", nunca inventado).
 *
 * Falha fechada por estado, nunca por número inventado:
 * - `logged-out`: sem sessão — a página mostra o exemplo com o convite
 *   para entrar;
 * - `unavailable`: os serviços comerciais estão desligados nesta entrada
 *   (`tonecos_commercial_mvp_disabled` — a entrada pública nunca importa
 *   controladores de auth; a conta real só existe na entrada comercial);
 * - `error`: qualquer outra falha — a página mostra o exemplo com aviso.
 *
 * NUNCA se lê dado de outro cliente: todos os serviços são "meus"
 * (o próprio `auth.uid()`), e nenhum CPF, endereço ou chave Pix é
 * exposto aqui — esses campos continuam só no `/perfil`.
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
import { getCustomerDashboardStats } from "@/services/customer/customer-dashboard-service";
import { fetchCustomerOrderProgress } from "@/services/customer/order-progress-service";
import {
  AKATSUKI_COLLECTION_SLUG,
  listMyCollectionProgress,
} from "@/services/collections/collection-progress-service";
import { createCanonicalPublicCatalogGateway } from "@/services/catalog/catalog-gateway-provider";
import type { ProductionStage } from "@/types/production";

export type RealTonecosAccountOrder = {
  id: string;
  createdAt: string;
  status: string;
  /** Modelos do pedido (`nome ×quantidade`, com o nome do catálogo público quando resolvido; senão, o slug do orçamento). */
  modelSummary: string;
  itemsCount: number;
  quotedAmount: number | null;
  depositAmount: number | null;
  remainingAmount: number | null;
  paymentStatus: string | null;
  /** Etapa na fila de produção; `null` = sem linha na fila, a confirmar. */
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
  /** Peças recebidas (`profiles.pieces_owned`); `null` = a confirmar. */
  piecesOwned: number | null;
  /** Peças da Akatsuki com entrega confirmada; `null` = a confirmar. */
  akatsukiOwned: number | null;
  /** Total de personagens da coleção Akatsuki; `null` = a confirmar. */
  akatsukiTotal: number | null;
  orders: RealTonecosAccountOrder[];
};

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

/** Peças recebidas é opcional: sem ela, o nível fica "a confirmar". */
async function loadPiecesOwned(userId: string): Promise<number | null> {
  try {
    const stats = await getCustomerDashboardStats(userId);
    const owned = stats.collector?.pieces_owned ?? null;
    return typeof owned === "number" &&
      Number.isSafeInteger(owned) &&
      owned >= 0
      ? owned
      : null;
  } catch {
    return null;
  }
}

/** Etapa de produção e rastreio de um pedido, lidos da mesma linha da fila. */
type OrderProgressSnapshot = {
  currentStage: ProductionStage | null;
  trackingCode: string | null;
  trackingCarrier: string | null;
};

const UNKNOWN_PROGRESS: OrderProgressSnapshot = {
  currentStage: null,
  trackingCode: null,
  trackingCarrier: null,
};

/** Sem linha na fila (ou sem leitura), etapa e rastreio ficam desconhecidos. */
async function loadOrderProgress(
  quoteId: string,
): Promise<OrderProgressSnapshot> {
  try {
    const progress = await fetchCustomerOrderProgress(
      quoteId,
      "standalone_purchase",
    );
    return {
      currentStage: progress.currentStage,
      trackingCode: progress.trackingCode,
      trackingCarrier: progress.trackingCarrier,
    };
  } catch {
    return UNKNOWN_PROGRESS;
  }
}

/**
 * Progresso da Akatsuki; sem coleção configurada no admin ou sem
 * leitura, fica "a confirmar" — nunca inventa um número.
 */
async function loadAkatsukiProgress(
  userId: string,
): Promise<{ owned: number; total: number } | null> {
  try {
    const progress = await listMyCollectionProgress(
      userId,
      AKATSUKI_COLLECTION_SLUG,
    );
    return progress === null
      ? null
      : { owned: progress.owned, total: progress.total };
  } catch {
    return null;
  }
}

/**
 * Nomes de exibição dos modelos dos pedidos, resolvidos no catálogo
 * público pelos slugs distintos dos orçamentos. Best-effort como as
 * demais leituras opcionais da conta: gateway não configurado,
 * modelo fora do catálogo público ou em quarentena (o gateway
 * rejeita a mídia selada) caem no slug — nunca inventa um nome.
 */
async function loadModelNames(
  quotes: CustomerCatalogQuote[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const slugs = [
    ...new Set(quotes.flatMap((quote) => quote.items.map((item) => item.slug))),
  ];
  if (slugs.length === 0) return names;

  let gateway: ReturnType<typeof createCanonicalPublicCatalogGateway>;
  try {
    gateway = createCanonicalPublicCatalogGateway(fetch);
  } catch {
    return names;
  }
  if (!gateway) return names;

  await Promise.all(
    slugs.map(async (slug) => {
      try {
        const model = await gateway.getModel(slug);
        if (model.name) names.set(slug, model.name);
      } catch {
        // Sem nome resolvido para este slug: o título mantém o slug.
      }
    }),
  );
  return names;
}

function toRealOrder(
  quote: CustomerCatalogQuote,
  progress: OrderProgressSnapshot,
  modelNames: Map<string, string>,
): RealTonecosAccountOrder {
  const itemsCount = quote.items.reduce(
    (total, item) => total + item.quantity,
    0,
  );
  return {
    id: quote.id,
    createdAt: quote.createdAt,
    status: quote.status,
    modelSummary: quote.items
      .map((item) => {
        const label = modelNames.get(item.slug) ?? item.slug;
        return item.quantity > 1 ? `${label} ×${item.quantity}` : label;
      })
      .join(", "),
    itemsCount,
    quotedAmount: quote.quotedAmount,
    depositAmount: quote.depositAmount,
    remainingAmount: quote.remainingAmount,
    paymentStatus: quote.paymentStatus,
    currentStage: progress.currentStage,
    trackingCode: progress.trackingCode,
    trackingCarrier: progress.trackingCarrier,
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
      listMyTonecosCoinEntries(20),
      loadMyCatalogQuotePage(user.id, { limit: 10 }),
    ]);
    const [piecesOwned, progresses, akatsuki, modelNames] =
      await Promise.all([
        loadPiecesOwned(user.id),
        Promise.all(quotes.rows.map((quote) => loadOrderProgress(quote.id))),
        loadAkatsukiProgress(user.id),
        loadModelNames(quotes.rows),
      ]);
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
        piecesOwned,
        akatsukiOwned: akatsuki === null ? null : akatsuki.owned,
        akatsukiTotal: akatsuki === null ? null : akatsuki.total,
        orders: quotes.rows.map((quote, index) =>
          toRealOrder(
            quote,
            progresses[index] ?? UNKNOWN_PROGRESS,
            modelNames,
          ),
        ),
      },
    };
  } catch {
    return { status: "error" };
  }
}
