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
 * - entregas de coleção: `listMyTonartPlanHistory` /
 *   `listSubscriberDeliveries` (`subscriber-dashboard-service`,
 *   assinaturas e entregas do próprio cliente) — cada entrega vira um
 *   pedido da conta, sem valores (o plano não é por entrega) e com o
 *   rastreio da própria linha da entrega; leitura opcional como as
 *   peças: se falhar, a conta segue sem os cartões de entrega;
 * - paginação: a carga inicial traz a 1ª página (10 orçamentos, 20
 *   movimentações); `ordersTotal` é o total de orçamentos da página
 *   (entregas NÃO entram nele) e as continuações
 *   `loadMoreRealAccountOrders` / `loadMoreRealAccountCoinEntries`
 *   reusam este mesmo pipeline. O extrato de Coins não tem total no
 *   serviço: `coinEntriesHasMore` é a heurística declarada "lote
 *   cheio (20) = pode haver mais";
 * - peças recebidas: `getCustomerDashboardStats` (`profiles.pieces_owned`,
 *   opcional — se falhar, o nível fica "a confirmar", nunca inventado);
 * - etapa de produção e rastreio: sem fonte viva — a leitura da fila
 *   de produção foi excisada (ato E2.1; a tabela `production_queue`
 *   não existe no banco atual), então a etapa fica desconhecida e o
 *   rastreio, ausente, até uma fonte nova ser ligada em
 *   `loadOrderProgress`;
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
import {
  listMyTonartPlanHistory,
  listSubscriberDeliveries,
  type TonartPlanDelivery,
  type TonartPlanHistoryEntry,
} from "@/services/customer/subscriber-dashboard-service";
import {
  AKATSUKI_COLLECTION_SLUG,
  listMyCollectionProgress,
} from "@/services/collections/collection-progress-service";
import { createCanonicalPublicCatalogGateway } from "@/services/catalog/catalog-gateway-provider";
import type { ProductionStage } from "@/types/production";

export type RealTonecosAccountOrder = {
  id: string;
  /** Origem do pedido: orçamento avulso (`quote`) ou entrega de plano de coleção (`collection_delivery`). */
  kind: "quote" | "collection_delivery";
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
  /** Total de orçamentos do cliente (todas as páginas); entregas de coleção não entram neste total. */
  ordersTotal: number;
  /** Heurística declarada: lote inicial cheio (20) = pode haver mais movimentações; o serviço de Coins não expõe total. */
  coinEntriesHasMore: boolean;
};

/** Tamanhos das páginas da conta: 10 orçamentos e 20 movimentações por lote. */
const QUOTE_PAGE_SIZE = 10;
export const COIN_ENTRIES_PAGE_SIZE = 20;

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

/**
 * Etapa e rastreio ficam desconhecidos: a leitura da fila de produção
 * (`production_queue`) foi excisada no ato E2.1 — a tabela não existe no
 * banco atual e a leitura só falhava, caindo sempre neste desconhecido.
 * Quando uma fonte viva de etapa/rastreio existir, ela entra aqui.
 */
async function loadOrderProgress(
  orderId: string,
  orderType: "standalone_purchase" | "subscription_delivery",
): Promise<OrderProgressSnapshot> {
  void orderId;
  void orderType;
  return UNKNOWN_PROGRESS;
}

/**
 * Histórico de planos é opcional como as peças: sem leitura, a conta
 * segue só com os orçamentos — nenhum cartão de entrega é inventado.
 */
async function loadPlanHistory(
  userId: string,
): Promise<TonartPlanHistoryEntry[]> {
  try {
    return await listMyTonartPlanHistory(userId);
  } catch {
    return [];
  }
}

/**
 * Nome do personagem de cada entrega, casado pelo id da entrega.
 * Best-effort: sem leitura (ou sem personagem), o título da entrega
 * cai no slug do modelo ou no número da entrega.
 */
async function loadDeliveryCharacterNames(
  history: TonartPlanHistoryEntry[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const subscriptionIds = history.map((entry) => entry.id);
  if (subscriptionIds.length === 0) return names;
  try {
    const deliveries = await listSubscriberDeliveries(subscriptionIds);
    for (const delivery of deliveries) {
      const name = delivery.collection_characters?.name?.trim();
      if (name) names.set(delivery.id, name);
    }
  } catch {
    // Sem os nomes: os títulos caem nos fallbacks de `toRealDeliveryOrder`.
  }
  return names;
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
    kind: "quote",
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
 * Uma entrega de plano como pedido da conta. Sem valores: o plano é
 * contratado pelo pacote, não por entrega — total/entrada/restante
 * ficam `null` e a tela não mostra valores. O rastreio é o da própria
 * linha da entrega; a tabela de entregas não guarda transportadora
 * (precedente do delivery-detail-service), então a transportadora
 * fica `null`. A etapa é best-effort pela fila (`subscription_delivery`):
 * sem linha na fila, fica `null` e o cartão sai sem etapa.
 */
function toRealDeliveryOrder(
  entry: TonartPlanHistoryEntry,
  delivery: TonartPlanDelivery,
  characterName: string | undefined,
  progress: OrderProgressSnapshot,
): RealTonecosAccountOrder {
  return {
    id: delivery.id,
    kind: "collection_delivery",
    createdAt: delivery.productionStartedAt ?? entry.createdAt,
    status: delivery.status,
    modelSummary:
      characterName ??
      delivery.modelSlug ??
      `Entrega ${delivery.deliveryNumber} — ${entry.collectionName ?? entry.planName}`,
    itemsCount: 1,
    quotedAmount: null,
    depositAmount: null,
    remainingAmount: null,
    paymentStatus: null,
    currentStage: progress.currentStage,
    trackingCode: delivery.trackingCode,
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
    const [profile, balance, entries, quotes, planHistory] =
      await Promise.all([
        getMyTonecosProfile(),
        getMyTonecosCoinBalance(),
        listMyTonecosCoinEntries(COIN_ENTRIES_PAGE_SIZE),
        loadMyCatalogQuotePage(user.id, { limit: QUOTE_PAGE_SIZE }),
        loadPlanHistory(user.id),
      ]);
    // Entregas ao fim do seu plano, ordenadas pelo número da entrega.
    const deliveryList = planHistory.flatMap((entry) =>
      [...entry.deliveries]
        .sort((a, b) => a.deliveryNumber - b.deliveryNumber)
        .map((delivery) => ({ entry, delivery })),
    );
    const [
      piecesOwned,
      progresses,
      akatsuki,
      modelNames,
      deliveryNames,
      deliveryProgresses,
    ] = await Promise.all([
      loadPiecesOwned(user.id),
      Promise.all(
        quotes.rows.map((quote) =>
          loadOrderProgress(quote.id, "standalone_purchase"),
        ),
      ),
      loadAkatsukiProgress(user.id),
      loadModelNames(quotes.rows),
      loadDeliveryCharacterNames(planHistory),
      Promise.all(
        deliveryList.map(({ delivery }) =>
          loadOrderProgress(delivery.id, "subscription_delivery"),
        ),
      ),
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
        orders: [
          ...quotes.rows.map((quote, index) =>
            toRealOrder(
              quote,
              progresses[index] ?? UNKNOWN_PROGRESS,
              modelNames,
            ),
          ),
          ...deliveryList.map(({ entry, delivery }, index) =>
            toRealDeliveryOrder(
              entry,
              delivery,
              deliveryNames.get(delivery.id),
              deliveryProgresses[index] ?? UNKNOWN_PROGRESS,
            ),
          ),
        ],
        ordersTotal: quotes.total,
        coinEntriesHasMore: entries.length === COIN_ENTRIES_PAGE_SIZE,
      },
    };
  } catch {
    return { status: "error" };
  }
}

/**
 * Próxima página de orçamentos da conta (paginação real): relê a
 * página no deslocamento pedido e passa pelas MESMAS conversões da
 * carga inicial — etapa/rastreio da fila e nomes do catálogo público.
 * Sem sessão, devolve lista vazia (a página mantém o que já mostrou).
 */
export async function loadMoreRealAccountOrders(
  offset: number,
): Promise<RealTonecosAccountOrder[]> {
  let user: { id: string; email: string | null } | null;
  try {
    user = await getTonecosCurrentUser();
  } catch {
    return [];
  }
  if (!user) return [];
  const page = await loadMyCatalogQuotePage(user.id, {
    limit: QUOTE_PAGE_SIZE,
    offset,
  });
  const [progresses, modelNames] = await Promise.all([
    Promise.all(
      page.rows.map((quote) =>
        loadOrderProgress(quote.id, "standalone_purchase"),
      ),
    ),
    loadModelNames(page.rows),
  ]);
  return page.rows.map((quote, index) =>
    toRealOrder(quote, progresses[index] ?? UNKNOWN_PROGRESS, modelNames),
  );
}

/** Próxima página do extrato de Coins, no mesmo tamanho de lote da carga inicial. */
export async function loadMoreRealAccountCoinEntries(
  offset: number,
): Promise<TonecosCoinEntry[]> {
  return listMyTonecosCoinEntries(COIN_ENTRIES_PAGE_SIZE, offset);
}
