import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { buildCollectorSettings } from "@/services/collector/collector-settings-service";
import { collectionPayment } from "@/services/collector/collection-payment";
import {
  DEFAULT_RANK_POINTS as rules,
  pointsForPiece,
  rankForPoints,
} from "@/services/collector/rank-points";
import { piecesForRank, rankProgress } from "./ranks";

const rankOf = (pieces: number, price: number | null) =>
  rankForPoints(pieces * pointsForPiece(price, rules), rules);

describe("ranks por pontos", () => {
  it("separa quem compra o mesmo número de peças com valores diferentes", () => {
    expect([rankOf(10, 100), rankOf(10, 300), rankOf(10, 500)]).toEqual([
      "D",
      "C",
      "B",
    ]);
  });

  it("mantém a régua antiga para a peça de R$ 300", () => {
    expect(
      (["D", "C", "B", "A", "S"] as const).map((l) =>
        piecesForRank(l, 300, rules),
      ),
    ).toEqual([3, 6, 12, 24, 36]);
  });

  it("conta peça antiga sem valor como R$ 300", () => {
    expect(pointsForPiece(null, rules)).toBe(pointsForPiece(300, rules));
  });

  it("calcula quanto falta e para no rank S", () => {
    expect(rankProgress(2000, rules)).toMatchObject({
      letter: "D",
      next: "C",
      missing: 400,
    });
    expect(rankProgress(99999, rules)).toMatchObject({
      letter: "S",
      next: null,
      missing: 0,
    });
  });
});

describe("configurações", () => {
  it("usa o banco chave a chave e recusa régua fora de ordem", () => {
    expect(
      buildCollectorSettings(new Map([["rank_points_per_piece", "50"]])).points
        .perPiece,
    ).toBe(50);
    expect(() =>
      buildCollectorSettings(new Map([["rank_min_points_d", "5000"]])),
    ).toThrow();
    expect(() =>
      buildCollectorSettings(
        new Map([["collection_payment_full_enabled", "sim"]]),
      ),
    ).toThrow();
  });

  it("divide o mensal por peça e aplica o desconto só no pagamento total", () => {
    const plan = { pieces: 6, price: 1350 };
    const payment = {
      monthlyEnabled: true,
      fullEnabled: true,
      fullDiscountPercent: 10,
    };
    expect(collectionPayment(plan, "monthly", payment)).toEqual({
      installments: 6,
      installment: 225,
      total: 1350,
    });
    expect(collectionPayment(plan, "full", payment)).toEqual({
      installments: 1,
      installment: 1215,
      total: 1215,
    });
  });
});
