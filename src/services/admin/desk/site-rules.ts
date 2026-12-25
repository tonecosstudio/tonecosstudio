import {
  buildCollectorSettings,
  COLLECTOR_SETTING_KEYS,
} from "@/services/collector/collector-settings-service";

/**
 * Regras que o painel edita. Cada grupo é gravado inteiro: o site recusa um
 * conjunto de faixas de entrada pela metade.
 */
export type RuleField = {
  key: string;
  label: string;
  unit: "R$" | "%" | "pontos" | "Coins";
  whole?: boolean;
};
export const COINS_FIELDS: RuleField[] = [
  {
    key: "coins_cashback_base_percent",
    label: "Cashback no rank E",
    unit: "%",
  },
  {
    key: "coins_cashback_collector_percent",
    label: "Cashback nos ranks D e C",
    unit: "%",
  },
  {
    key: "coins_cashback_legend_percent",
    label: "Cashback nos ranks B, A e S",
    unit: "%",
  },
  {
    key: "coins_usage_cap_percent",
    label: "Quanto da peça os Coins pagam, no máximo",
    unit: "%",
  },
  {
    key: "coins_plan_bonus_per_piece",
    label: "Coins por peça de coleção",
    unit: "Coins",
    whole: true,
  },
];
export const DEPOSIT_FIELDS: RuleField[] = [
  {
    key: "deposit_tier_1_max_price",
    label: "Primeira faixa: peças até",
    unit: "R$",
  },
  {
    key: "deposit_tier_1_amount",
    label: "Primeira faixa: entrada de",
    unit: "R$",
  },
  {
    key: "deposit_tier_2_max_price",
    label: "Segunda faixa: peças até",
    unit: "R$",
  },
  {
    key: "deposit_tier_2_amount",
    label: "Segunda faixa: entrada de",
    unit: "R$",
  },
  {
    key: "deposit_tier_3_amount",
    label: "Acima disso: entrada de",
    unit: "R$",
  },
];
export const RANK_FIELDS: RuleField[] = [
  { key: "rank_points_per_piece", label: "Pontos por peça", unit: "pontos" },
  {
    key: "rank_points_per_real",
    label: "Pontos por real gasto",
    unit: "pontos",
  },
  {
    key: "rank_unknown_piece_value",
    label: "Valor de peça sem preço",
    unit: "R$",
  },
  { key: "rank_min_points_d", label: "Rank D a partir de", unit: "pontos" },
  { key: "rank_min_points_c", label: "Rank C a partir de", unit: "pontos" },
  { key: "rank_min_points_b", label: "Rank B a partir de", unit: "pontos" },
  { key: "rank_min_points_a", label: "Rank A a partir de", unit: "pontos" },
  { key: "rank_min_points_s", label: "Rank S a partir de", unit: "pontos" },
  {
    key: "collection_full_discount_percent",
    label: "Desconto da coleção paga de uma vez",
    unit: "%",
  },
];

export type RuleGroup = "coins" | "deposit" | "rank";
/** Texto do problema, ou `null` quando pode gravar. */
export function ruleProblem(
  group: RuleGroup,
  values: Record<string, string>,
): string | null {
  const fields = {
    coins: COINS_FIELDS,
    deposit: DEPOSIT_FIELDS,
    rank: RANK_FIELDS,
  }[group];
  for (const field of fields) {
    const raw = values[field.key] ?? "";
    const value = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(value) || value < 0)
      return `Confira o campo “${field.label}”.`;
    if (field.unit === "%" && value > 100)
      return `“${field.label}” não pode passar de 100%.`;
    if (field.whole && !Number.isInteger(value))
      return `“${field.label}” precisa ser um número inteiro.`;
  }
  const of = (key: string) => Number(values[key]);
  if (group === "coins") {
    return of("coins_cashback_base_percent") <=
      of("coins_cashback_collector_percent") &&
      of("coins_cashback_collector_percent") <=
        of("coins_cashback_legend_percent")
      ? null
      : "O cashback não pode diminuir quando o cliente sobe de rank.";
  }
  if (group === "deposit") {
    if (of("deposit_tier_1_max_price") >= of("deposit_tier_2_max_price"))
      return "A segunda faixa precisa ir além da primeira.";
    return of("deposit_tier_1_amount") <= of("deposit_tier_2_amount") &&
      of("deposit_tier_2_amount") <= of("deposit_tier_3_amount")
      ? null
      : "A entrada não pode diminuir em uma peça mais cara.";
  }
  try {
    buildCollectorSettings(
      new Map(COLLECTOR_SETTING_KEYS.map((key) => [key, values[key] ?? ""])),
    );
    return null;
  } catch {
    return "Cada rank precisa pedir mais pontos que o anterior, e pelo menos uma forma de pagamento da coleção deve ficar ligada.";
  }
}
