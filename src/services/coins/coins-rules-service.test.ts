import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  calculateCoinsForOrder,
  clearCoinsRulesCache,
  fetchCoinsRules,
  fetchCoinsRulesWithSource,
  levelForPiecesReceived,
  nextLevelForPiecesReceived,
  type CoinsRules,
} from "./coins-rules-service";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  in: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from },
}));

vi.mock("@/lib/logger", () => ({
  log: { error: mocks.error, warn: mocks.warn },
}));

const official = {
  coins_cashback_base_percent: "5",
  coins_cashback_collector_percent: "7",
  coins_cashback_legend_percent: "8",
  coins_usage_cap_percent: "40",
  coins_plan_bonus_per_piece: "10",
};

const rules: CoinsRules = {
  cashbackBasePercent: 5,
  cashbackCollectorPercent: 7,
  cashbackLegendPercent: 8,
  usageCapPercent: 40,
  planBonusPerPiece: 10,
};

function rows(source: Record<string, unknown> = official) {
  return Object.entries(source).map(([key, value]) => ({ key, value }));
}

/** Reserva local: Coins só na assinatura, sem cashback em pedido avulso. */
const localRules: CoinsRules = {
  ...rules,
  cashbackBasePercent: 0,
  cashbackCollectorPercent: 0,
  cashbackLegendPercent: 0,
};

describe("TONART Coins rules — single authority", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearCoinsRulesCache();
    mocks.from.mockReturnValue({ select: mocks.select });
    mocks.select.mockReturnValue({ in: mocks.in });
    mocks.in.mockResolvedValue({ data: rows(), error: null });
  });

  it("reads only the Coins rule keys from system_settings", async () => {
    const result = await fetchCoinsRules();
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith("system_settings");
    expect(mocks.select).toHaveBeenCalledExactlyOnceWith("key, value");
    expect(mocks.in).toHaveBeenCalledExactlyOnceWith("key", [
      "coins_cashback_base_percent",
      "coins_cashback_collector_percent",
      "coins_cashback_legend_percent",
      "coins_usage_cap_percent",
      "coins_plan_bonus_per_piece",
    ]);
    expect(result).toEqual(rules);
  });

  it("reports the bank as the source when the keys are present", async () => {
    const result = await fetchCoinsRulesWithSource();
    expect(result).toEqual({ rules, source: "supabase" });
  });

  it("caches a successful canonical read until invalidated", async () => {
    const first = await fetchCoinsRules();
    const again = await fetchCoinsRules();
    expect(again).toBe(first);
    expect(mocks.in).toHaveBeenCalledTimes(1);
    clearCoinsRulesCache();
    await fetchCoinsRules();
    expect(mocks.in).toHaveBeenCalledTimes(2);
  });

  it.each([
    "coins_cashback_base_percent",
    "coins_cashback_collector_percent",
    "coins_cashback_legend_percent",
    "coins_usage_cap_percent",
    "coins_plan_bonus_per_piece",
  ])("uses the local fallback when official rule %s is absent", async (key) => {
    const input = { ...official };
    delete (input as Record<string, unknown>)[key];
    mocks.in.mockResolvedValue({ data: rows(input), error: null });
    await expect(fetchCoinsRules()).resolves.toEqual(localRules);
    const sourced = await fetchCoinsRulesWithSource();
    expect(sourced.source).toBe("local-fallback");
    expect(mocks.warn).toHaveBeenCalled();
  });

  it("uses the local fallback when the bank read fails", async () => {
    mocks.in.mockResolvedValueOnce({
      data: null,
      error: { message: "offline" },
    });
    const result = await fetchCoinsRulesWithSource();
    expect(result).toEqual({
      rules: localRules,
      source: "local-fallback",
    });
    expect(mocks.warn).toHaveBeenCalled();
  });

  it("uses the local fallback when the bank read throws", async () => {
    mocks.in.mockRejectedValueOnce(new Error("network down"));
    const result = await fetchCoinsRulesWithSource();
    expect(result).toEqual({
      rules: localRules,
      source: "local-fallback",
    });
  });

  it.each([
    ["coins_cashback_base_percent", "101"],
    ["coins_cashback_collector_percent", "4"],
    ["coins_cashback_legend_percent", "6"],
    ["coins_usage_cap_percent", "101"],
    ["coins_plan_bonus_per_piece", "2.5"],
  ])("refuses an inconsistent Coins rule %s", async (key, raw) => {
    mocks.in.mockResolvedValueOnce({
      data: rows({ ...official, [key]: raw }),
      error: null,
    });
    await expect(fetchCoinsRules()).rejects.toThrow(
      "Regra de Coins inválida: " + key,
    );
  });

  it("maps pieces received to the official levels and rates", () => {
    expect(levelForPiecesReceived(0, rules)).toMatchObject({
      name: "SEM NÍVEL",
      cashbackPercent: 5,
    });
    expect(levelForPiecesReceived(1, rules)).toMatchObject({
      name: "ENTUSIASTA",
      cashbackPercent: 5,
    });
    expect(levelForPiecesReceived(3, rules)).toMatchObject({
      name: "COLECIONADOR",
      cashbackPercent: 7,
    });
    expect(levelForPiecesReceived(6, rules)).toMatchObject({
      name: "GUARDIÃO",
      cashbackPercent: 7,
    });
    expect(levelForPiecesReceived(12, rules)).toMatchObject({
      name: "LENDA",
      cashbackPercent: 8,
    });
    expect(levelForPiecesReceived(24, rules)).toMatchObject({
      name: "MESTRE",
      cashbackPercent: 8,
    });
    expect(levelForPiecesReceived(36, rules)).toMatchObject({
      name: "IMORTAL",
      cashbackPercent: 8,
    });
    expect(levelForPiecesReceived(100, rules).name).toBe("IMORTAL");
    expect(() => levelForPiecesReceived(-1, rules)).toThrow(
      "Regra de Coins inválida: piecesReceived",
    );
    expect(() => levelForPiecesReceived(1.5, rules)).toThrow(
      "Regra de Coins inválida: piecesReceived",
    );
  });

  it("maps pieces received to the next level above them (L7)", () => {
    expect(nextLevelForPiecesReceived(0, rules)).toMatchObject({
      name: "ENTUSIASTA",
      minPieces: 1,
    });
    expect(nextLevelForPiecesReceived(11, rules)).toMatchObject({
      name: "LENDA",
      minPieces: 12,
    });
    expect(nextLevelForPiecesReceived(12, rules)).toMatchObject({
      name: "MESTRE",
      minPieces: 24,
    });
    expect(nextLevelForPiecesReceived(35, rules)).toMatchObject({
      name: "IMORTAL",
      minPieces: 36,
    });
    expect(nextLevelForPiecesReceived(36, rules)).toBeNull();
    expect(nextLevelForPiecesReceived(100, rules)).toBeNull();
    expect(() => nextLevelForPiecesReceived(-1, rules)).toThrow(
      "Regra de Coins inválida: piecesReceived",
    );
  });

  it("calculates cashback and cap for an avulso order", () => {
    // Padrão do concept: peça de R$ 300, 0 peças recebidas.
    expect(
      calculateCoinsForOrder({ value: 300, piecesReceived: 0, rules }),
    ).toEqual({
      level: { minPieces: 0, name: "SEM NÍVEL", cashbackPercent: 5 },
      cashbackPercent: 5,
      cashbackCoins: 15,
      capCoins: 120,
    });
    // Peça de R$ 1.200, 6 peças recebidas: 7% de 1.200 = 84 Coins.
    expect(
      calculateCoinsForOrder({ value: 1200, piecesReceived: 6, rules }),
    ).toMatchObject({
      level: { name: "GUARDIÃO", cashbackPercent: 7 },
      cashbackCoins: 84,
      capCoins: 480,
    });
    expect(() =>
      calculateCoinsForOrder({ value: -1, piecesReceived: 0, rules }),
    ).toThrow("Regra de Coins inválida: value");
  });
});
