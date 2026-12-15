import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadMoreRealAccountCoinEntries,
  loadMoreRealAccountOrders,
  loadRealTonecosAccount,
} from "./tonart-real-account";

const getTonecosCurrentUser = vi.fn();
const getMyTonecosProfile = vi.fn();
const getMyTonecosCoinBalance = vi.fn();
const listMyTonecosCoinEntries = vi.fn();
const loadMyCatalogQuotePage = vi.fn();
const getCustomerDashboardStats = vi.fn();
const listMyTonartPlanHistory = vi.fn();
const listSubscriberDeliveries = vi.fn();
const fetchCustomerOrderProgress = vi.fn();
const listMyCollectionProgress = vi.fn();
const createCanonicalPublicCatalogGateway = vi.fn();

vi.mock("@/services/customer/tonecos-account-service", () => ({
  getTonecosCurrentUser: (...args: unknown[]) => getTonecosCurrentUser(...args),
  getMyTonecosProfile: (...args: unknown[]) => getMyTonecosProfile(...args),
}));

vi.mock("@/services/coins/tonecos-coins-service", () => ({
  getMyTonecosCoinBalance: (...args: unknown[]) =>
    getMyTonecosCoinBalance(...args),
  listMyTonecosCoinEntries: (...args: unknown[]) =>
    listMyTonecosCoinEntries(...args),
}));

vi.mock("@/services/customer/catalog-quote-service", () => ({
  loadMyCatalogQuotePage: (...args: unknown[]) =>
    loadMyCatalogQuotePage(...args),
}));

vi.mock("@/services/customer/customer-dashboard-service", () => ({
  getCustomerDashboardStats: (...args: unknown[]) =>
    getCustomerDashboardStats(...args),
}));

vi.mock("@/services/customer/subscriber-dashboard-service", () => ({
  listMyTonartPlanHistory: (...args: unknown[]) =>
    listMyTonartPlanHistory(...args),
  listSubscriberDeliveries: (...args: unknown[]) =>
    listSubscriberDeliveries(...args),
}));

vi.mock("@/services/customer/order-progress-service", () => ({
  fetchCustomerOrderProgress: (...args: unknown[]) =>
    fetchCustomerOrderProgress(...args),
}));

vi.mock("@/services/catalog/catalog-gateway-provider", () => ({
  createCanonicalPublicCatalogGateway: (...args: unknown[]) =>
    createCanonicalPublicCatalogGateway(...args),
}));

vi.mock("@/services/collections/collection-progress-service", () => ({
  AKATSUKI_COLLECTION_SLUG: "akatsuki",
  listMyCollectionProgress: (...args: unknown[]) =>
    listMyCollectionProgress(...args),
}));

const USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "cliente@exemplo.br",
};

function mockLoggedIn() {
  getTonecosCurrentUser.mockResolvedValue(USER);
  getMyTonecosProfile.mockResolvedValue({
    full_name: "Cliente Real",
    email: "cliente@exemplo.br",
  });
  getMyTonecosCoinBalance.mockResolvedValue({
    balance: 150,
    totalEarned: 200,
    totalSpent: 50,
    totalExpired: 25,
    nextExpiryAt: "2027-03-01T12:00:00.000Z",
    entryCount: 2,
    updatedAt: "2026-11-12T16:00:00.000Z",
  });
  listMyTonecosCoinEntries.mockResolvedValue([
    {
      id: "c0000000-0000-4000-8000-000000000001",
      delta: 100,
      type: "admin_credit",
      reason: "Bônus de boas-vindas",
      createdAt: "2026-11-12T16:00:00.000Z",
    },
  ]);
  loadMyCatalogQuotePage.mockResolvedValue({
    total: 1,
    limit: 10,
    offset: 0,
    rows: [
      {
        id: "a0000000-0000-4000-8000-000000000001",
        status: "pending",
        createdAt: "2026-11-10T12:00:00.000Z",
        items: [{ slug: "naruto", quantity: 1 }],
        quotedAmount: 300,
        depositAmount: 50,
        remainingAmount: 250,
        paymentStatus: null,
      },
    ],
  });
  getCustomerDashboardStats.mockResolvedValue({
    collector: { pieces_owned: 4 },
  });
  listMyTonartPlanHistory.mockResolvedValue([]);
  listSubscriberDeliveries.mockResolvedValue([]);
  fetchCustomerOrderProgress.mockResolvedValue({
    currentStage: "painting",
  });
  createCanonicalPublicCatalogGateway.mockReturnValue(null);
  listMyCollectionProgress.mockResolvedValue({
    collectionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    collectionSlug: "akatsuki",
    collectionName: "Akatsuki",
    total: 12,
    owned: 5,
    ownedCharacterIds: [],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("loadRealTonecosAccount", () => {
  it("resolves the order model names in the public catalog (L2)", async () => {
    mockLoggedIn();
    const getModel = vi.fn().mockResolvedValue({ name: "Naruto Uzumaki" });
    createCanonicalPublicCatalogGateway.mockReturnValue({ getModel });
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.orders[0].modelSummary).toBe("Naruto Uzumaki");
    expect(getModel).toHaveBeenCalledExactlyOnceWith("naruto");
  });

  it("keeps the slug when the catalog cannot resolve the name (L2)", async () => {
    mockLoggedIn();
    const getModel = vi
      .fn()
      .mockRejectedValue(new Error("catalog_model_media_restricted"));
    createCanonicalPublicCatalogGateway.mockReturnValue({ getModel });
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.orders[0].modelSummary).toBe("naruto");
  });

  it("resolves each distinct slug only once across orders (L2)", async () => {
    mockLoggedIn();
    loadMyCatalogQuotePage.mockResolvedValue({
      total: 2,
      limit: 10,
      offset: 0,
      rows: [
        {
          id: "a0000000-0000-4000-8000-000000000001",
          status: "pending",
          createdAt: "2026-11-10T12:00:00.000Z",
          items: [{ slug: "zoro", quantity: 2 }],
          quotedAmount: 600,
          depositAmount: 100,
          remainingAmount: 500,
          paymentStatus: null,
        },
        {
          id: "a0000000-0000-4000-8000-000000000002",
          status: "answered",
          createdAt: "2026-11-11T12:00:00.000Z",
          items: [{ slug: "zoro", quantity: 1 }],
          quotedAmount: 300,
          depositAmount: 50,
          remainingAmount: 250,
          paymentStatus: null,
        },
      ],
    });
    const getModel = vi.fn().mockResolvedValue({ name: "Zoro" });
    createCanonicalPublicCatalogGateway.mockReturnValue({ getModel });
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(getModel).toHaveBeenCalledExactlyOnceWith("zoro");
    expect(result.account.orders[0].modelSummary).toBe("Zoro ×2");
    expect(result.account.orders[1].modelSummary).toBe("Zoro");
  });

  it("returns logged-out without a session", async () => {
    getTonecosCurrentUser.mockResolvedValue(null);
    await expect(loadRealTonecosAccount()).resolves.toEqual({
      status: "logged-out",
    });
    expect(getMyTonecosProfile).not.toHaveBeenCalled();
  });

  it("carries the shipment tracking from the production queue", async () => {
    mockLoggedIn();
    fetchCustomerOrderProgress.mockResolvedValue({
      currentStage: "shipped",
      trackingCode: "AA123456789BR",
      trackingCarrier: "Correios",
    });
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.orders[0].currentStage).toBe("shipped");
    expect(result.account.orders[0].trackingCode).toBe("AA123456789BR");
    expect(result.account.orders[0].trackingCarrier).toBe("Correios");
  });

  it("carries the bonus validity from the coin balance", async () => {
    mockLoggedIn();
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.coinsTotalExpired).toBe(25);
    expect(result.account.coinsNextExpiryAt).toBe(
      "2027-03-01T12:00:00.000Z",
    );
  });

  it("returns unavailable when the commercial entry is disabled", async () => {
    getTonecosCurrentUser.mockRejectedValue(
      new Error("tonecos_commercial_mvp_disabled"),
    );
    await expect(loadRealTonecosAccount()).resolves.toEqual({
      status: "unavailable",
    });
  });

  it("loads profile, coins, quotes and pieces for a logged-in customer", async () => {
    mockLoggedIn();
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.displayName).toBe("Cliente Real");
    expect(result.account.email).toBe("cliente@exemplo.br");
    expect(result.account.coinsBalance).toBe(150);
    expect(result.account.coinsTotalEarned).toBe(200);
    expect(result.account.piecesOwned).toBe(4);
    expect(result.account.akatsukiOwned).toBe(5);
    expect(result.account.akatsukiTotal).toBe(12);
    expect(result.account.orders).toHaveLength(1);
    expect(result.account.orders[0]).toMatchObject({
      status: "pending",
      modelSummary: "naruto",
      quotedAmount: 300,
      depositAmount: 50,
      remainingAmount: 250,
      currentStage: "painting",
    });
    expect(loadMyCatalogQuotePage).toHaveBeenCalledWith(USER.id, {
      limit: 10,
    });
  });

  it("keeps the account when pieces and production stage are unknown", async () => {
    mockLoggedIn();
    getCustomerDashboardStats.mockRejectedValue(new Error("offline"));
    fetchCustomerOrderProgress.mockRejectedValue(
      new Error("Pedido nao encontrado na fila de producao"),
    );
    listMyCollectionProgress.mockRejectedValue(new Error("offline"));
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.piecesOwned).toBeNull();
    expect(result.account.akatsukiOwned).toBeNull();
    expect(result.account.akatsukiTotal).toBeNull();
    expect(result.account.orders[0].currentStage).toBeNull();
  });

  it("returns error when a required source fails", async () => {
    mockLoggedIn();
    getMyTonecosProfile.mockRejectedValue(new Error("boom"));
    await expect(loadRealTonecosAccount()).resolves.toEqual({
      status: "error",
    });
  });

  it("shows collection deliveries as account orders (L4)", async () => {
    mockLoggedIn();
    listMyTonartPlanHistory.mockResolvedValue([
      {
        id: "sub-1",
        planName: "Trimestral",
        collectionName: "Akatsuki",
        createdAt: "2026-10-01T12:00:00.000Z",
        deliveries: [
          {
            id: "del-2",
            subscriptionId: "sub-1",
            status: "scheduled",
            deliveryNumber: 2,
            trackingCode: null,
            modelSlug: "pain",
            productionStartedAt: null,
            deliveryDate: null,
            shippingDate: null,
            expectedDeliveryDate: null,
          },
          {
            id: "del-1",
            subscriptionId: "sub-1",
            status: "shipped",
            deliveryNumber: 1,
            trackingCode: "AA123456789BR",
            modelSlug: "itachi",
            productionStartedAt: "2026-11-01T12:00:00.000Z",
            deliveryDate: null,
            shippingDate: "2026-11-20T12:00:00.000Z",
            expectedDeliveryDate: null,
          },
        ],
      },
    ]);
    listSubscriberDeliveries.mockResolvedValue([
      {
        id: "del-1",
        status: "shipped",
        delivery_number: 1,
        delivery_order: 1,
        tracking_code: "AA123456789BR",
        collections: { id: "col-1", name: "Akatsuki" },
        collection_characters: { name: "Itachi Uchiha", description: null },
      },
    ]);
    fetchCustomerOrderProgress.mockImplementation(
      async (orderId: string, orderType: string) => {
        if (orderType === "subscription_delivery" && orderId === "del-1") {
          throw new Error("Pedido nao encontrado na fila de producao");
        }
        return { currentStage: "painting" };
      },
    );
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.orders).toHaveLength(3);
    expect(result.account.orders[0].kind).toBe("quote");
    const first = result.account.orders[1];
    expect(first).toMatchObject({
      id: "del-1",
      kind: "collection_delivery",
      modelSummary: "Itachi Uchiha",
      status: "shipped",
      trackingCode: "AA123456789BR",
      trackingCarrier: null,
      quotedAmount: null,
      depositAmount: null,
      remainingAmount: null,
      currentStage: null,
      createdAt: "2026-11-01T12:00:00.000Z",
    });
    const second = result.account.orders[2];
    expect(second).toMatchObject({
      id: "del-2",
      kind: "collection_delivery",
      modelSummary: "pain",
      status: "scheduled",
      trackingCode: null,
      currentStage: "painting",
      createdAt: "2026-10-01T12:00:00.000Z",
    });
    expect(fetchCustomerOrderProgress).toHaveBeenCalledWith(
      "del-1",
      "subscription_delivery",
    );
    expect(listSubscriberDeliveries).toHaveBeenCalledWith(["sub-1"]);
  });

  it("falls back to the delivery number title without character or slug (L4)", async () => {
    mockLoggedIn();
    listMyTonartPlanHistory.mockResolvedValue([
      {
        id: "sub-1",
        planName: "Trimestral",
        collectionName: "Akatsuki",
        createdAt: "2026-10-01T12:00:00.000Z",
        deliveries: [
          {
            id: "del-3",
            subscriptionId: "sub-1",
            status: "scheduled",
            deliveryNumber: 3,
            trackingCode: null,
            modelSlug: null,
            productionStartedAt: null,
            deliveryDate: null,
            shippingDate: null,
            expectedDeliveryDate: null,
          },
        ],
      },
    ]);
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.orders).toHaveLength(2);
    expect(result.account.orders[1].modelSummary).toBe(
      "Entrega 3 — Akatsuki",
    );
  });

  it("keeps the account real when the plan history fails (L4)", async () => {
    mockLoggedIn();
    listMyTonartPlanHistory.mockRejectedValue(new Error("offline"));
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.orders).toHaveLength(1);
    expect(result.account.orders[0].kind).toBe("quote");
  });


  it("exposes the quote total and the full-lot coin heuristic (L5)", async () => {
    mockLoggedIn();
    loadMyCatalogQuotePage.mockResolvedValue({
      total: 23,
      limit: 10,
      offset: 0,
      rows: [
        {
          id: "a0000000-0000-4000-8000-000000000001",
          status: "pending",
          createdAt: "2026-11-10T12:00:00.000Z",
          items: [{ slug: "naruto", quantity: 1 }],
          quotedAmount: 300,
          depositAmount: 50,
          remainingAmount: 250,
          paymentStatus: null,
        },
      ],
    });
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.ordersTotal).toBe(23);
    // Lote inicial de 1 movimentação (< 20): sem heurística de "há mais".
    expect(result.account.coinEntriesHasMore).toBe(false);
  });

  it("marks a full coin lot as possibly having more entries (L5)", async () => {
    mockLoggedIn();
    listMyTonecosCoinEntries.mockResolvedValue(
      Array.from({ length: 20 }, (_, i) => ({
        id: `c0000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
        delta: 10,
        type: "admin_credit",
        reason: `Movimento ${i + 1}`,
        createdAt: "2026-11-12T16:00:00.000Z",
      })),
    );
    const result = await loadRealTonecosAccount();
    expect(result.status).toBe("real");
    if (result.status !== "real") return;
    expect(result.account.coinEntriesHasMore).toBe(true);
  });

  it("loads the next order page through the same pipeline (L5)", async () => {
    mockLoggedIn();
    loadMyCatalogQuotePage.mockResolvedValue({
      total: 23,
      limit: 10,
      offset: 10,
      rows: [
        {
          id: "a0000000-0000-4000-8000-000000000002",
          status: "answered",
          createdAt: "2026-11-09T12:00:00.000Z",
          items: [{ slug: "zoro", quantity: 1 }],
          quotedAmount: 300,
          depositAmount: 50,
          remainingAmount: 250,
          paymentStatus: null,
        },
      ],
    });
    const getModel = vi.fn().mockResolvedValue({ name: "Zoro" });
    createCanonicalPublicCatalogGateway.mockReturnValue({ getModel });
    const more = await loadMoreRealAccountOrders(10);
    expect(loadMyCatalogQuotePage).toHaveBeenCalledWith(USER.id, {
      limit: 10,
      offset: 10,
    });
    expect(more).toHaveLength(1);
    expect(more[0]).toMatchObject({
      id: "a0000000-0000-4000-8000-000000000002",
      kind: "quote",
      modelSummary: "Zoro",
      currentStage: "painting",
    });
  });

  it("loads the next coin entries page with limit and offset (L5)", async () => {
    mockLoggedIn();
    const entries = [
      {
        id: "c0000000-0000-4000-8000-000000000021",
        delta: 10,
        type: "admin_credit",
        reason: "Movimento 21",
        createdAt: "2026-11-11T16:00:00.000Z",
      },
    ];
    listMyTonecosCoinEntries.mockResolvedValue(entries);
    const more = await loadMoreRealAccountCoinEntries(20);
    expect(listMyTonecosCoinEntries).toHaveBeenCalledWith(20, 20);
    expect(more).toEqual(entries);
  });

});
