import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadRealTonecosAccount } from "./tonart-real-account";

const getTonecosCurrentUser = vi.fn();
const getMyTonecosProfile = vi.fn();
const getMyTonecosCoinBalance = vi.fn();
const listMyTonecosCoinEntries = vi.fn();
const loadMyCatalogQuotePage = vi.fn();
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

vi.mock("@/services/catalog/catalog-gateway-provider", () => ({
  createCanonicalPublicCatalogGateway: (...args: unknown[]) =>
    createCanonicalPublicCatalogGateway(...args),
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
  createCanonicalPublicCatalogGateway.mockReturnValue(null);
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
    expect(result.account.orders[0].modelSummary).toBe("Naruto");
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
    expect(result.account.orders).toHaveLength(1);
    expect(result.account.orders[0]).toMatchObject({
      status: "pending",
      modelSummary: "Naruto",
      quotedAmount: 300,
      depositAmount: 50,
      remainingAmount: 250,
      currentStage: null,
    });
    expect(loadMyCatalogQuotePage).toHaveBeenCalledWith(USER.id, {
      limit: 50,
    });
  });


  it("returns error when a required source fails", async () => {
    mockLoggedIn();
    getMyTonecosProfile.mockRejectedValue(new Error("boom"));
    await expect(loadRealTonecosAccount()).resolves.toEqual({
      status: "error",
    });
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



});
