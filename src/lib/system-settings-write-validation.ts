import { parseSystemSettingNumber } from "@/lib/system-settings-values";

/**
 * Validação de escrita das chaves comerciais de `system_settings`.
 *
 * Os serviços de leitura (`coins-rules-service`,
 * `pricing-settings-service`) impõem faixas e tipos e falham fechado
 * quando o banco guarda um valor fora delas — mas a escrita do editor
 * genérico de settings gravava texto livre, sem nenhuma validação: um
 * valor inválido só aparecia depois, quebrando a exibição das regras.
 * Esta validação espelha, na escrita, exatamente as faixas/tipos que a
 * leitura impõe para as chaves de Coins e de entrada/preço, e falha
 * fechado com erro claro antes de qualquer RPC.
 *
 * Escopo: só as chaves comerciais conhecidas abaixo. Qualquer outra
 * chave do editor genérico (textos, prazos de outras telas, flags)
 * passa intacta — a validação especializada delas vive nas próprias
 * telas/serviços. Regras que cruzam chaves (ex.: cashback de
 * colecionador >= base) são conferidas entre as chaves presentes no
 * mesmo lote de escrita; o que já está no banco fora do lote continua
 * sob a guarda da leitura, que segue falhando fechado.
 */

const PERCENT_KEYS = [
  "coins_cashback_base_percent",
  "coins_cashback_collector_percent",
  "coins_cashback_legend_percent",
  "coins_usage_cap_percent",
  "pix_discount_percentage",
] as const;

function invalid(key: string, detail: string): Error {
  return new Error(`Configuração comercial inválida: ${key} ${detail}`);
}

function parseKnownNumber(key: string, rawValue: string): number {
  try {
    return parseSystemSettingNumber(key, rawValue);
  } catch {
    throw invalid(key, "deve ser um número");
  }
}

function assertInRange(
  key: string,
  value: number,
  { min, max }: { min: number; max?: number },
): void {
  if (!Number.isFinite(value) || value < min || (max !== undefined && value > max)) {
    throw invalid(
      key,
      max !== undefined
        ? `deve estar entre ${min} e ${max}`
        : `deve ser maior ou igual a ${min}`,
    );
  }
}

function assertGreaterThanZero(key: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw invalid(key, "deve ser maior que zero");
  }
}

function assertIntegerAtLeast(key: string, value: number, min: number): void {
  if (!Number.isInteger(value) || value < min) {
    throw invalid(key, `deve ser um número inteiro maior ou igual a ${min}`);
  }
}

export function assertValidCommercialSettingValues(
  updates: Record<string, string>,
): void {
  const parsed = new Map<string, number>();
  const parseKey = (key: string): number | undefined => {
    const rawKey = Object.keys(updates).find(
      (candidate) => candidate.trim().toLowerCase() === key,
    );
    if (rawKey === undefined) return undefined;
    const value = parseKnownNumber(key, updates[rawKey]);
    parsed.set(key, value);
    return value;
  };

  for (const key of PERCENT_KEYS) {
    const value = parseKey(key);
    if (value !== undefined) assertInRange(key, value, { min: 0, max: 100 });
  }

  const bonus = parseKey("coins_plan_bonus_per_piece");
  if (bonus !== undefined) {
    assertIntegerAtLeast("coins_plan_bonus_per_piece", bonus, 0);
  }

  const base = parsed.get("coins_cashback_base_percent");
  const collector = parsed.get("coins_cashback_collector_percent");
  const legend = parsed.get("coins_cashback_legend_percent");
  if (base !== undefined && collector !== undefined && collector < base) {
    throw invalid(
      "coins_cashback_collector_percent",
      "não pode ser menor que coins_cashback_base_percent",
    );
  }
  if (collector !== undefined && legend !== undefined && legend < collector) {
    throw invalid(
      "coins_cashback_legend_percent",
      "não pode ser menor que coins_cashback_collector_percent",
    );
  }

  const priceFull = parseKey("default_price_full");
  if (priceFull !== undefined) assertGreaterThanZero("default_price_full", priceFull);

  const pricePix = parseKey("default_price_pix");
  if (pricePix !== undefined) {
    assertGreaterThanZero("default_price_pix", pricePix);
    if (priceFull !== undefined && pricePix > priceFull) {
      throw invalid(
        "default_price_pix",
        "não pode superar default_price_full",
      );
    }
  }

  const deposit = parseKey("default_deposit_amount");
  if (deposit !== undefined) {
    const caps = [priceFull, pricePix].filter(
      (value): value is number => value !== undefined,
    );
    assertInRange("default_deposit_amount", deposit, {
      min: 0,
      ...(caps.length > 0 ? { max: Math.min(...caps) } : {}),
    });
  }

  const tier1Max = parseKey("deposit_tier_1_max_price");
  if (tier1Max !== undefined) {
    assertGreaterThanZero("deposit_tier_1_max_price", tier1Max);
  }
  const tier2Max = parseKey("deposit_tier_2_max_price");
  if (tier2Max !== undefined) {
    assertGreaterThanZero("deposit_tier_2_max_price", tier2Max);
    if (tier1Max !== undefined && tier2Max <= tier1Max) {
      throw invalid(
        "deposit_tier_2_max_price",
        "deve ser maior que deposit_tier_1_max_price",
      );
    }
  }

  const tierAmountCaps: Array<[string, number | undefined]> = [
    ["deposit_tier_1_amount", tier1Max],
    ["deposit_tier_2_amount", tier2Max],
    ["deposit_tier_3_amount", tier2Max],
  ];
  for (const [key, cap] of tierAmountCaps) {
    const value = parseKey(key);
    if (value !== undefined) {
      assertInRange(key, value, {
        min: 0,
        ...(cap !== undefined ? { max: cap } : {}),
      });
    }
  }

  const productionLimit = parseKey("monthly_production_limit");
  if (productionLimit !== undefined) {
    assertIntegerAtLeast("monthly_production_limit", productionLimit, 1);
  }

  const salesOpenDay = parseKey("sales_open_day");
  if (salesOpenDay !== undefined) {
    if (
      !Number.isInteger(salesOpenDay) ||
      salesOpenDay < 1 ||
      salesOpenDay > 31
    ) {
      throw invalid("sales_open_day", "deve ser um número inteiro entre 1 e 31");
    }
  }
}
