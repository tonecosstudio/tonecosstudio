import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  depositForPrice,
  fetchDepositTiers,
  standardDepositTiers,
} from "./deposit-tiers";

const read = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ in: read }) }) },
}));
vi.mock("@/lib/logger", () => ({ log: { error: vi.fn(), warn: vi.fn() } }));

const saved = {
  deposit_tier_1_max_price: "400",
  deposit_tier_1_amount: "60",
  deposit_tier_2_max_price: "1000",
  deposit_tier_2_amount: "120",
  deposit_tier_3_amount: "250",
};
const answer = (settings: Record<string, string>) =>
  read.mockResolvedValue({
    data: Object.entries(settings).map(([key, value]) => ({ key, value })),
    error: null,
  });

describe("entrada por faixa de preço", () => {
  beforeEach(() => read.mockReset());

  it("usa o que a equipe salvou, sem depender de nenhuma outra regra", async () => {
    answer(saved);
    const tiers = await fetchDepositTiers();
    expect(
      [400, 401, 1000, 1001].map((price) => depositForPrice(price, tiers)),
    ).toEqual([60, 120, 120, 250]);
    expect(read.mock.calls[0][1]).toEqual(Object.keys(saved));
  });

  it("usa os valores padrão só quando o banco não tem nenhum", async () => {
    answer({});
    expect(await fetchDepositTiers()).toEqual(standardDepositTiers());
  });

  it.each([
    ["incompleto", { deposit_tier_1_amount: "60" }],
    ["fora de ordem", { ...saved, deposit_tier_2_max_price: "300" }],
    ["entrada maior que o preço", { ...saved, deposit_tier_1_amount: "500" }],
    ["negativo", { ...saved, deposit_tier_3_amount: "-1" }],
  ])("recusa conjunto %s", async (_name, settings) => {
    answer(settings);
    await expect(fetchDepositTiers()).rejects.toThrow("Entrada");
  });

  it("repassa a falha de leitura e recusa preço inválido", async () => {
    read.mockResolvedValue({ data: null, error: { message: "sem acesso" } });
    await expect(fetchDepositTiers()).rejects.toThrow("sem acesso");
    expect(() => depositForPrice(-1, standardDepositTiers())).toThrow();
  });
});
