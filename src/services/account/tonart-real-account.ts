/**
 * Conta real do cliente, lida só dos serviços da própria conta: perfil,
 * Coins, pedidos avulsos e entregas de coleção. A etapa de produção e o
 * rastreio dos pedidos avulsos entram em `useAccountData`, pela leitura
 * `getMyOrderProgress`. Leituras opcionais (planos, nomes do catálogo) que
 * falham não derrubam a conta, e nenhum número é inventado.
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
import {
  listMyTonartPlanHistory,
  listSubscriberDeliveries,
  type TonartPlanDelivery,
  type TonartPlanHistoryEntry,
} from "@/services/customer/subscriber-dashboard-service";
import { createCanonicalPublicCatalogGateway } from "@/services/catalog/catalog-gateway-provider";
import type { ProductionStage } from "@/types/production";

export type RealTonecosAccountOrder = {
  id: string;
  /** Origem do pedido: orçamento avulso (`quote`) ou entrega de plano de coleção (`collection_delivery`). */
  kind: "quote" | "collection_delivery";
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

/** Sem nome no catálogo, o endereço da peça vira texto: "hulk-cinza", "Hulk cinza". */
function nameFromSlug(slug: string): string {
  const words = slug.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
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
    kind: "quote",
    createdAt: quote.createdAt,
    status: quote.status,
    items,
    modelSummary: items
      .map(({ name, quantity }) => (quantity > 1 ? `${name} ×${quantity}` : name))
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

/** Entrega de plano como pedido da conta: sem valores, porque o plano é pago pelo pacote. */
function toRealDeliveryOrder(
  entry: TonartPlanHistoryEntry,
  delivery: TonartPlanDelivery,
  characterName: string | undefined,
): RealTonecosAccountOrder {
  const name =
    characterName ??
    (delivery.modelSlug ? nameFromSlug(delivery.modelSlug) : undefined) ??
    `Entrega ${delivery.deliveryNumber}, ${entry.collectionName ?? entry.planName}`;
  return {
    id: delivery.id,
    kind: "collection_delivery",
    createdAt: delivery.productionStartedAt ?? entry.createdAt,
    status: delivery.status,
    items: delivery.modelSlug
      ? [{ slug: delivery.modelSlug, name, quantity: 1 }]
      : [],
    modelSummary: name,
    quotedAmount: null,
    depositAmount: null,
    remainingAmount: null,
    paymentStatus: null,
    currentStage: null,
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
    const [modelNames, deliveryNames] = await Promise.all([
      loadModelNames(quotes.rows),
      loadDeliveryCharacterNames(planHistory),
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
        orders: [
          ...quotes.rows.map((quote) => toRealOrder(quote, modelNames)),
          ...deliveryList.map(({ entry, delivery }) =>
            toRealDeliveryOrder(entry, delivery, deliveryNames.get(delivery.id)),
          ),
        ],
        coinEntriesHasMore: entries.length === COIN_ENTRIES_PAGE_SIZE,
      },
    };
  } catch {
    return { status: "error" };
  }
}
