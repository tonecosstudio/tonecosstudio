/**
 * Visão de exibição da Minha Conta — o formato que a página e os
 * cartões entendem, seja a conta de exemplo (manifesto versionado) ou
 * a conta real (serviços comerciais). Nada aqui inventa dado: campo
 * sem fonte real é `null` e a página mostra "a confirmar". Validade
 * dos bônus segue a mesma regra: sem fonte, 0/`null` e a tela não
 * exibe vencimento nem vencidos.
 *
 * Paginação: `ordersTotal` conta só os orçamentos (as entregas de
 * coleção moram na mesma lista, mas não fazem parte do total da
 * página de orçamentos); `hasMoreOrders` compara os orçamentos já
 * carregados com esse total. Os conversores `realOrderToView` /
 * `coinEntryToView` são exportados para a página converter as
 * páginas seguintes pela MESMA conversão da carga inicial.
 */

import type { ExampleAccount } from "./tonart-account-example";
import type {
  RealTonecosAccount,
  RealTonecosAccountOrder,
} from "./tonart-real-account";
import type { TonecosCoinEntry } from "@/services/coins/tonecos-coins-service";
import type { ProductionStage } from "@/types/production";
import { getOrderStatusLabel } from "@/config/admin-order-status";

export type AccountViewOrder = {
  id: string;
  /** Origem do pedido: orçamento avulso ou entrega de plano de coleção. */
  kind: "quote" | "collection_delivery";
  title: string;
  statusLabel: string;
  createdAt: string | null;
  image: string | null;
  imageAlt: string | null;
  currentStage: ProductionStage | null;
  /** Rastreio do envio; `null` = sem código (a tela não exibe a linha). */
  trackingCode: string | null;
  trackingCarrier: string | null;
  /** Modelos e valores, só quando existem no pedido real. */
  detail: string | null;
};

export type AccountViewCoinEntry = {
  id: string;
  delta: number;
  reason: string;
  createdAt: string;
};

export type AccountView = {
  mode: "example" | "real";
  displayName: string | null;
  email: string | null;
  /** Peças recebidas; `null` = a confirmar (nível sem número inventado). */
  piecesReceived: number | null;
  coinsBalance: number;
  coinsTotalEarned: number | null;
  coinsTotalSpent: number | null;
  coinsTotalExpired: number;
  coinsNextExpiryAt: string | null;
  coinEntries: AccountViewCoinEntry[];
  orders: AccountViewOrder[];
  /** Total de orçamentos do cliente (todas as páginas); entregas não entram. */
  ordersTotal: number;
  /** Ainda há orçamentos além dos já carregados (`orçamentos carregados < ordersTotal`). */
  hasMoreOrders: boolean;
  /** Heurística do extrato: lote cheio = pode haver mais movimentações (sem total no serviço). */
  coinEntriesHasMore: boolean;
  /** Peças da Akatsuki; `null` = sem fonte verificada, a confirmar. */
  akatsukiOwned: number | null;
  akatsukiTotal: number;
  akatsukiImage: string | null;
  akatsukiImageAlt: string | null;
};

export function exampleAccountToView(account: ExampleAccount): AccountView {
  return {
    mode: "example",
    displayName: null,
    email: null,
    piecesReceived: account.profile.piecesReceived,
    coinsBalance: account.coins.balance,
    coinsTotalEarned: null,
    coinsTotalSpent: null,
    coinsTotalExpired: 0,
    coinsNextExpiryAt: null,
    coinEntries: [],
    orders: account.orders.map((order) => ({
      id: order.id,
      kind: "quote",
      title: order.character,
      statusLabel: "Em produção",
      createdAt: null,
      image: order.image,
      imageAlt: order.imageAlt,
      currentStage: order.currentStage,
      trackingCode: null,
      trackingCarrier: null,
      detail: null,
    })),
    ordersTotal: account.orders.length,
    hasMoreOrders: false,
    coinEntriesHasMore: false,
    akatsukiOwned: account.akatsuki.ownedCount,
    akatsukiTotal: account.akatsuki.total,
    akatsukiImage: account.akatsuki.image,
    akatsukiImageAlt: account.akatsuki.imageAlt,
  };
}

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/** Conversão de UM pedido real — a mesma da carga inicial e das páginas seguintes. */
export function realOrderToView(
  order: RealTonecosAccountOrder,
): AccountViewOrder {
  const parts: string[] = [order.modelSummary];
  if (order.quotedAmount !== null) {
    parts.push(`Total ${formatBrl(order.quotedAmount)}`);
  }
  if (order.depositAmount !== null) {
    parts.push(`Entrada ${formatBrl(order.depositAmount)}`);
  }
  if (order.remainingAmount !== null) {
    parts.push(`Restante ${formatBrl(order.remainingAmount)}`);
  }
  return {
    id: order.id,
    kind: order.kind ?? "quote",
    title: order.modelSummary,
    statusLabel: getOrderStatusLabel(order.status),
    createdAt: order.createdAt,
    image: null,
    imageAlt: null,
    currentStage: order.currentStage,
    trackingCode: order.trackingCode ?? null,
    trackingCarrier: order.trackingCarrier ?? null,
    detail: parts.join(" · "),
  };
}

/** Conversão de UMA movimentação de Coins — idem `realOrderToView`. */
export function coinEntryToView(entry: TonecosCoinEntry): AccountViewCoinEntry {
  return {
    id: entry.id,
    delta: entry.delta,
    reason: entry.reason,
    createdAt: entry.createdAt,
  };
}

export function realAccountToView(account: RealTonecosAccount): AccountView {
  // O total é da página de orçamentos: só os pedidos `quote` contam
  // contra ele — as entregas de coleção aparecem na mesma lista, mas
  // não são orçamentos e não entram na conta da paginação.
  const quotesLoaded = account.orders.filter(
    (order) => (order.kind ?? "quote") === "quote",
  ).length;
  const ordersTotal = account.ordersTotal ?? quotesLoaded;
  return {
    mode: "real",
    displayName: account.displayName,
    email: account.email,
    piecesReceived: account.piecesOwned,
    coinsBalance: account.coinsBalance,
    coinsTotalEarned: account.coinsTotalEarned,
    coinsTotalSpent: account.coinsTotalSpent,
    coinsTotalExpired: account.coinsTotalExpired ?? 0,
    coinsNextExpiryAt: account.coinsNextExpiryAt ?? null,
    coinEntries: account.coinEntries.map(coinEntryToView),
    orders: account.orders.map(realOrderToView),
    ordersTotal,
    hasMoreOrders: quotesLoaded < ordersTotal,
    coinEntriesHasMore: account.coinEntriesHasMore ?? false,
    akatsukiOwned: account.akatsukiOwned ?? null,
    akatsukiTotal: account.akatsukiTotal ?? 12,
    akatsukiImage: null,
    akatsukiImageAlt: null,
  };
}
