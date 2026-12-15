import { describe, expect, it } from "vitest";
import { realAccountToView } from "./tonart-account-view";
import type {
  RealTonecosAccount,
  RealTonecosAccountOrder,
} from "./tonart-real-account";

function makeOrder(
  overrides: Partial<RealTonecosAccountOrder> = {},
): RealTonecosAccountOrder {
  return {
    id: "a0000000-0000-4000-8000-000000000001",
    kind: "quote",
    createdAt: "2026-11-10T12:00:00.000Z",
    status: "pending",
    modelSummary: "naruto",
    itemsCount: 1,
    quotedAmount: null,
    depositAmount: null,
    remainingAmount: null,
    paymentStatus: null,
    currentStage: null,
    trackingCode: null,
    trackingCarrier: null,
    ...overrides,
  };
}

function makeAccount(orders: RealTonecosAccountOrder[]): RealTonecosAccount {
  return {
    displayName: "Cliente Real",
    email: "cliente@exemplo.br",
    coinsBalance: 0,
    coinsTotalEarned: 0,
    coinsTotalSpent: 0,
    coinsTotalExpired: 0,
    coinsNextExpiryAt: null,
    coinEntries: [],
    piecesOwned: null,
    akatsukiOwned: null,
    akatsukiTotal: null,
    orders,
    ordersTotal: orders.length,
    coinEntriesHasMore: false,
  };
}

describe("realAccountToView — status do pedido (L1)", () => {
  it.each([
    ["pending", "Pendente"],
    ["reviewing", "Em Análise"],
    ["answered", "Respondido"],
    ["archived", "Arquivado"],
  ])(
    "traduz o status %s para %s pelo mapa canônico de status",
    (status, label) => {
      const view = realAccountToView(makeAccount([makeOrder({ status })]));
      expect(view.orders[0].statusLabel).toBe(label);
    },
  );

  it("mantém o valor cru em status desconhecido (fallback do mapa)", () => {
    const view = realAccountToView(
      makeAccount([makeOrder({ status: "status_novo" })]),
    );
    expect(view.orders[0].statusLabel).toBe("status_novo");
  });
});
