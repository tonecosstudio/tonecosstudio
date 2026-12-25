import { describe, expect, it } from "vitest";
import {
  DEFAULT_COLLECTOR_SETTINGS,
  toSettingValues,
} from "@/services/collector/collector-settings-service";
import { ruleProblem } from "./site-rules";

const coins = {
  coins_cashback_base_percent: "5",
  coins_cashback_collector_percent: "7",
  coins_cashback_legend_percent: "8",
  coins_usage_cap_percent: "40",
  coins_plan_bonus_per_piece: "10",
};
const deposit = {
  deposit_tier_1_max_price: "500",
  deposit_tier_1_amount: "50",
  deposit_tier_2_max_price: "1500",
  deposit_tier_2_amount: "100",
  deposit_tier_3_amount: "200",
};

describe("regras editadas no painel", () => {
  it("aceita as regras em vigor", () => {
    expect(ruleProblem("coins", coins)).toBeNull();
    expect(ruleProblem("deposit", deposit)).toBeNull();
    expect(
      ruleProblem("rank", toSettingValues(DEFAULT_COLLECTOR_SETTINGS)),
    ).toBeNull();
  });
  it("recusa o que quebraria o site", () => {
    expect(
      ruleProblem("coins", { ...coins, coins_cashback_legend_percent: "3" }),
    ).toMatch(/não pode diminuir/);
    expect(
      ruleProblem("coins", { ...coins, coins_usage_cap_percent: "140" }),
    ).toMatch(/100%/);
    expect(
      ruleProblem("deposit", { ...deposit, deposit_tier_2_max_price: "400" }),
    ).toMatch(/segunda faixa/);
    expect(
      ruleProblem("deposit", { ...deposit, deposit_tier_3_amount: "" }),
    ).toMatch(/Confira/);
    expect(
      ruleProblem("rank", {
        ...toSettingValues(DEFAULT_COLLECTOR_SETTINGS),
        rank_min_points_s: "10",
      }),
    ).toMatch(/Cada rank/);
  });
});
