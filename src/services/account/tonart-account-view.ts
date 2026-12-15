/**
 * Visão de exibição da Minha Conta — o formato que a página e os
 * cartões entendem, seja a conta de exemplo (manifesto versionado) ou
 * a conta real (serviços comerciais). Nada aqui inventa dado: campo
 * sem fonte real é `null` e a página mostra "a confirmar". Validade
 * dos bônus segue a mesma regra: sem fonte, 0/`null` e a tela não
 * exibe vencimento nem vencidos.
 */

import type { ExampleAccount } from "./tonart-account-example";
import type { RealTonecosAccount } from "./tonart-real-account";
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

export function realAccountToView(account: RealTonecosAccount): AccountView {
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
    coinEntries: account.coinEntries.map((entry) => ({
      id: entry.id,
      delta: entry.delta,
      reason: entry.reason,
      createdAt: entry.createdAt,
    })),
    orders: account.orders.map((order) => {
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
    }),
    akatsukiOwned: account.akatsukiOwned ?? null,
    akatsukiTotal: account.akatsukiTotal ?? 12,
    akatsukiImage: null,
    akatsukiImageAlt: null,
  };
}
