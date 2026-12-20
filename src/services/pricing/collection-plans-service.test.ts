import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearCollectionPlansCache,
  fetchCollectionPlansWithSource,
} from "./collection-plans-service";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  inList: vi.fn(),
  fetchCoinsRules: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from },
}));

vi.mock("@/services/coins/coins-rules-service", () => ({
  fetchCoinsRules: mocks.fetchCoinsRules,
}));

// Espelho local vigente (manifesto comercial): os valores decididos
// pelo dono — avulso 300, trimestral 750, semestral 1350, completa
// 2400; bônus de plano 10 Coins por peça (0/30/60/120).
const mirrorPlans = [
  { plan: "avulso", pieces: 1, price: 300, pricePerPiece: 300, bonusCoins: 0 },
  {
    plan: "trimestral",
    pieces: 3,
    price: 750,
    pricePerPiece: 250,
    bonusCoins: 30,
  },
  {
    plan: "semestral",
    pieces: 6,
    price: 1350,
    pricePerPiece: 225,
    bonusCoins: 60,
  },
  {
    plan: "completa",
    pieces: 12,
    price: 2400,
    pricePerPiece: 200,
    bonusCoins: 120,
  },
];

function dbRow(
  plan_type: string,
  price: number,
  deliveries_total: number,
  price_pix: number = price,
) {
  return { plan_type, price_full: price, price_pix, price, deliveries_total };
}

const coinsRules = {
  cashbackBasePercent: 5,
  cashbackCollectorPercent: 7,
  cashbackLegendPercent: 8,
  usageCapPercent: 40,
  planBonusPerPiece: 10,
};

describe("collection plans vitrine SSOT", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearCollectionPlansCache();
    mocks.from.mockReturnValue({ select: mocks.select });
    mocks.select.mockReturnValue({ eq: mocks.eq });
    mocks.eq.mockReturnValue({ in: mocks.inList });
    mocks.inList.mockResolvedValue({ data: [], error: null });
    mocks.fetchCoinsRules.mockResolvedValue(coinsRules);
  });

  it("uses the local mirror while no plan is active in the bank (dormant commerce)", async () => {
    const result = await fetchCollectionPlansWithSource();
    expect(result.source).toBe("local-fallback");
    expect(result.plans).toEqual(mirrorPlans);
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith("subscription_plans");
    expect(mocks.fetchCoinsRules).not.toHaveBeenCalled();
  });

  it("uses the local mirror when the bank read fails", async () => {
    mocks.inList.mockResolvedValue({
      data: null,
      error: { message: "plans offline" },
    });
    const result = await fetchCollectionPlansWithSource();
    expect(result.source).toBe("local-fallback");
    expect(result.plans).toEqual(mirrorPlans);
  });

  it("lets the bank govern when the sellable set is active — an admin price edit reaches the vitrine", async () => {
    mocks.inList.mockResolvedValue({
      data: [
        dbRow("avulso", 320, 1),
        dbRow("trimestral", 750, 3),
        dbRow("semestral", 1350, 6),
      ],
      error: null,
    });
    const result = await fetchCollectionPlansWithSource();
    expect(result.source).toBe("supabase");
    expect(result.plans).toEqual([
      {
        plan: "avulso",
        pieces: 1,
        price: 320,
        pricePerPiece: 320,
        bonusCoins: 0,
      },
      {
        plan: "trimestral",
        pieces: 3,
        price: 750,
        pricePerPiece: 250,
        bonusCoins: 30,
      },
      {
        plan: "semestral",
        pieces: 6,
        price: 1350,
        pricePerPiece: 225,
        bonusCoins: 60,
      },
      // Completa sem linha anual ativa: cartão do espelho.
      {
        plan: "completa",
        pieces: 12,
        price: 2400,
        pricePerPiece: 200,
        bonusCoins: 120,
      },
    ]);
  });

  it("uses an active annual row for the completa plan when one exists", async () => {
    mocks.inList.mockResolvedValue({
      data: [
        dbRow("avulso", 300, 1),
        dbRow("trimestral", 750, 3),
        dbRow("semestral", 1350, 6),
        dbRow("anual", 2600, 12),
      ],
      error: null,
    });
    const result = await fetchCollectionPlansWithSource();
    expect(result.source).toBe("supabase");
    expect(result.plans[3]).toEqual({
      plan: "completa",
      pieces: 12,
      price: 2600,
      pricePerPiece: 2600 / 12,
      bonusCoins: 120,
    });
  });

  it("keeps the whole mirror when the active sellable set is incomplete", async () => {
    mocks.inList.mockResolvedValue({
      data: [dbRow("avulso", 320, 1), dbRow("trimestral", 750, 3)],
      error: null,
    });
    const result = await fetchCollectionPlansWithSource();
    expect(result.source).toBe("local-fallback");
    expect(result.plans).toEqual(mirrorPlans);
  });

  it("derives the displayed bonus from the Coins rule in force, not a constant", async () => {
    mocks.fetchCoinsRules.mockResolvedValue({
      ...coinsRules,
      planBonusPerPiece: 5,
    });
    mocks.inList.mockResolvedValue({
      data: [
        dbRow("avulso", 300, 1),
        dbRow("trimestral", 750, 3),
        dbRow("semestral", 1350, 6),
      ],
      error: null,
    });
    const result = await fetchCollectionPlansWithSource();
    expect(result.plans.map((plan) => plan.bonusCoins)).toEqual([
      0, 15, 30, 120,
    ]);
  });

  it.each([
    ["price_pix different from price_full", dbRow("avulso", 300, 1, 290)],
    ["deliveries_total off the plan contract", dbRow("trimestral", 750, 4)],
    ["non-positive price", dbRow("semestral", 0, 6)],
    ["price with more than two decimals", dbRow("avulso", 300.005, 1)],
  ])(
    "fails closed on an active row outside the bank contract (%s)",
    async (_label, badRow) => {
      const goodRows = [
        dbRow("avulso", 300, 1),
        dbRow("trimestral", 750, 3),
        dbRow("semestral", 1350, 6),
      ].filter((row) => row.plan_type !== badRow.plan_type);
      mocks.inList.mockResolvedValue({
        data: [...goodRows, badRow],
        error: null,
      });
      await expect(fetchCollectionPlansWithSource()).rejects.toThrow(
        "Configuração de planos de coleção inválida",
      );
    },
  );

  it("fails closed on a duplicated active plan_type", async () => {
    mocks.inList.mockResolvedValue({
      data: [
        dbRow("avulso", 300, 1),
        dbRow("avulso", 310, 1),
        dbRow("trimestral", 750, 3),
        dbRow("semestral", 1350, 6),
      ],
      error: null,
    });
    await expect(fetchCollectionPlansWithSource()).rejects.toThrow(
      "Configuração de planos de coleção inválida",
    );
  });

  it("propagates a Coins rules failure instead of composing an offer without its bonus rule", async () => {
    mocks.fetchCoinsRules.mockRejectedValue(
      new Error("Regra de Coins inválida: coins_plan_bonus_per_piece"),
    );
    mocks.inList.mockResolvedValue({
      data: [
        dbRow("avulso", 300, 1),
        dbRow("trimestral", 750, 3),
        dbRow("semestral", 1350, 6),
      ],
      error: null,
    });
    await expect(fetchCollectionPlansWithSource()).rejects.toThrow(
      "Regra de Coins inválida",
    );
  });
});
