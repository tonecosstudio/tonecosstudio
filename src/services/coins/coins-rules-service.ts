/**
 * TONART Coins — regras oficiais (SSOT).
 *
 * Cashback, teto de uso e bônus de coleção vivem no Supabase
 * system_settings, como as demais regras comerciais — nunca como
 * constantes no navegador. O banco é tentado primeiro e sempre vence
 * quando tem as chaves. Só quando as chaves ainda não existem no banco
 * (ou a leitura falha) vale o fallback local temporário
 * (`src/services/commercial/tonart-commercial-fallback.json`, mesmos
 * valores da decisão comercial do dono, 06/12/2026) — e quem exibe as
 * regras avisa que a fonte é o fallback, nunca o banco. Valor presente
 * no banco mas inválido continua falhando fechado: o fallback não
 * mascara dado corrompido.
 *
 * Decisão comercial do dono (06/12/2026): cashback 5% base, 7% a partir de
 * 3 peças recebidas, 8% a partir de 12 peças; teto de uso de 40% do valor
 * da peça; bônus do plano de 10 Coins por peça (não soma com o cashback);
 * 1 Coin = R$ 1 de desconto.
 */

import { supabase } from "@/integrations/supabase/client";
import { log } from "@/lib/logger";
import { parseSystemSettingNumber } from "@/lib/system-settings-values";
import {
  FALLBACK_COINS_KEYS,
  getLocalFallbackSettings,
  type CommercialRulesSource,
} from "@/services/commercial/tonart-commercial-fallback";

export type { CommercialRulesSource } from "@/services/commercial/tonart-commercial-fallback";

export interface CoinsRules {
  cashbackBasePercent: number;
  cashbackCollectorPercent: number;
  cashbackLegendPercent: number;
  usageCapPercent: number;
  planBonusPerPiece: number;
}

export type CoinsLevelName =
  | "SEM NÍVEL"
  | "ENTUSIASTA"
  | "COLECIONADOR"
  | "GUARDIÃO"
  | "LENDA"
  | "MESTRE"
  | "IMORTAL";

export interface CoinsLevel {
  minPieces: number;
  name: CoinsLevelName;
  cashbackPercent: number;
}

const REQUIRED_COINS_KEYS = FALLBACK_COINS_KEYS;

let cachedRules: {
  rules: CoinsRules;
  source: CommercialRulesSource;
} | null = null;
let cacheTimestamp = 0;
const CACHE_DURATION = 5 * 60 * 1000;

function assertFiniteInRange(
  key: string,
  value: number,
  { min, max = Number.POSITIVE_INFINITY }: { min: number; max?: number },
): number {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`Regra de Coins inválida: ${key}`);
  }

  return value;
}

function assertFiniteNonNegative(key: string, value: number): number {
  const checked = assertFiniteInRange(key, value, { min: 0 });
  if (!Number.isInteger(checked)) {
    throw new Error(`Regra de Coins inválida: ${key}`);
  }
  return checked;
}

function readRequiredSetting(
  settings: ReadonlyMap<string, unknown>,
  key: string,
): number {
  if (!settings.has(key)) {
    throw new Error(`Regra de Coins ausente: ${key}`);
  }

  return parseSystemSettingNumber(key, settings.get(key));
}

/**
 * A tabela de níveis montada das regras — fonte única de
 * `levelForPiecesReceived` e de `nextLevelForPiecesReceived`, para o
 * nível exibido e a progressão rumo ao próximo nunca divergirem.
 */
function coinsLevels(rules: CoinsRules): CoinsLevel[] {
  return [
    {
      minPieces: 0,
      name: "SEM NÍVEL",
      cashbackPercent: rules.cashbackBasePercent,
    },
    {
      minPieces: 1,
      name: "ENTUSIASTA",
      cashbackPercent: rules.cashbackBasePercent,
    },
    {
      minPieces: 3,
      name: "COLECIONADOR",
      cashbackPercent: rules.cashbackCollectorPercent,
    },
    {
      minPieces: 6,
      name: "GUARDIÃO",
      cashbackPercent: rules.cashbackCollectorPercent,
    },
    {
      minPieces: 12,
      name: "LENDA",
      cashbackPercent: rules.cashbackLegendPercent,
    },
    {
      minPieces: 24,
      name: "MESTRE",
      cashbackPercent: rules.cashbackLegendPercent,
    },
    {
      minPieces: 36,
      name: "IMORTAL",
      cashbackPercent: rules.cashbackLegendPercent,
    },
  ];
}

export function levelForPiecesReceived(
  piecesReceived: number,
  rules: CoinsRules,
): CoinsLevel {
  if (!Number.isInteger(piecesReceived) || piecesReceived < 0) {
    throw new Error("Regra de Coins inválida: piecesReceived");
  }

  const levels = coinsLevels(rules);

  return levels.reduce(
    (current, level) => (piecesReceived >= level.minPieces ? level : current),
    levels[0],
  );
}

/**
 * O próximo nível acima das peças recebidas — o primeiro da tabela
 * com `minPieces` maior; `null` no topo (IMORTAL). É dele que as telas
 * derivam "X de N peças rumo ao …", nunca de limiares literais.
 */
export function nextLevelForPiecesReceived(
  piecesReceived: number,
  rules: CoinsRules,
): CoinsLevel | null {
  if (!Number.isInteger(piecesReceived) || piecesReceived < 0) {
    throw new Error("Regra de Coins inválida: piecesReceived");
  }

  return (
    coinsLevels(rules).find((level) => level.minPieces > piecesReceived) ??
    null
  );
}

export function calculateCoinsForOrder(input: {
  value: number;
  piecesReceived: number;
  rules: CoinsRules;
}): {
  level: CoinsLevel;
  cashbackPercent: number;
  cashbackCoins: number;
  capCoins: number;
} {
  const { value, piecesReceived, rules } = input;
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Regra de Coins inválida: value");
  }

  const level = levelForPiecesReceived(piecesReceived, rules);
  return {
    level,
    cashbackPercent: level.cashbackPercent,
    cashbackCoins: Math.round((value * level.cashbackPercent) / 100),
    capCoins: Math.floor((value * rules.usageCapPercent) / 100),
  };
}

/**
 * Valida o mapa de chaves e monta as regras. Usado tanto para os valores
 * lidos do banco quanto para o fallback local — a validação é a mesma, e
 * valor inválido falha fechado nos dois casos.
 */
function buildCoinsRules(
  settingValues: ReadonlyMap<string, unknown>,
): CoinsRules {
  const cashbackBasePercent = assertFiniteInRange(
    "coins_cashback_base_percent",
    readRequiredSetting(settingValues, "coins_cashback_base_percent"),
    { min: 0, max: 100 },
  );
  const cashbackCollectorPercent = assertFiniteInRange(
    "coins_cashback_collector_percent",
    readRequiredSetting(settingValues, "coins_cashback_collector_percent"),
    { min: 0, max: 100 },
  );
  const cashbackLegendPercent = assertFiniteInRange(
    "coins_cashback_legend_percent",
    readRequiredSetting(settingValues, "coins_cashback_legend_percent"),
    { min: 0, max: 100 },
  );
  const usageCapPercent = assertFiniteInRange(
    "coins_usage_cap_percent",
    readRequiredSetting(settingValues, "coins_usage_cap_percent"),
    { min: 0, max: 100 },
  );
  const planBonusPerPiece = assertFiniteNonNegative(
    "coins_plan_bonus_per_piece",
    readRequiredSetting(settingValues, "coins_plan_bonus_per_piece"),
  );

  if (
    cashbackCollectorPercent < cashbackBasePercent ||
    cashbackLegendPercent < cashbackCollectorPercent
  ) {
    throw new Error(
      "Regras de Coins inválidas: o cashback de colecionador deve ser maior ou igual ao base e o de lenda maior ou igual ao de colecionador",
    );
  }

  return {
    cashbackBasePercent,
    cashbackCollectorPercent,
    cashbackLegendPercent,
    usageCapPercent,
    planBonusPerPiece,
  };
}

export async function fetchCoinsRulesWithSource(
  options: { forceRefresh?: boolean } = {},
): Promise<{ rules: CoinsRules; source: CommercialRulesSource }> {
  const now = Date.now();
  if (
    !options.forceRefresh &&
    cachedRules &&
    now - cacheTimestamp < CACHE_DURATION
  ) {
    return cachedRules;
  }

  const resolveFromFallback = () => {
    const resolved = {
      rules: buildCoinsRules(getLocalFallbackSettings()),
      source: "local-fallback" as const,
    };
    cachedRules = resolved;
    cacheTimestamp = now;
    return resolved;
  };

  let settingValues: Map<string, unknown> | null = null;
  try {
    const { data: systemSettings, error } = await supabase
      .from("system_settings")
      .select("key, value")
      .in("key", [...REQUIRED_COINS_KEYS]);

    if (error) {
      log.warn("Regras de Coins do fallback local (leitura do banco falhou)", {
        error: error.message,
      });
    } else {
      // Mapa local: o `let` externo não é capturado dentro do forEach.
      const values = new Map<string, unknown>();
      (systemSettings ?? []).forEach((setting) => {
        values.set(setting.key, setting.value);
      });
      settingValues = values;
    }
  } catch (readError) {
    log.warn("Regras de Coins do fallback local (leitura do banco falhou)", {
      error: readError instanceof Error ? readError.message : String(readError),
    });
  }

  if (settingValues === null) {
    return resolveFromFallback();
  }

  // Constante a partir daqui: o mapa do banco não é mais nulo.
  const bankSettings: Map<string, unknown> = settingValues;

  if (REQUIRED_COINS_KEYS.some((key) => !bankSettings.has(key))) {
    log.warn("Regras de Coins do fallback local (chaves ausentes no banco)");
    return resolveFromFallback();
  }

  // Todas as chaves presentes no banco: valor inválido falha fechado —
  // o fallback não mascara dado corrompido.
  try {
    const cashbackBasePercent = assertFiniteInRange(
      "coins_cashback_base_percent",
      readRequiredSetting(bankSettings, "coins_cashback_base_percent"),
      { min: 0, max: 100 },
    );
    const cashbackCollectorPercent = assertFiniteInRange(
      "coins_cashback_collector_percent",
      readRequiredSetting(bankSettings, "coins_cashback_collector_percent"),
      { min: 0, max: 100 },
    );
    const cashbackLegendPercent = assertFiniteInRange(
      "coins_cashback_legend_percent",
      readRequiredSetting(bankSettings, "coins_cashback_legend_percent"),
      { min: 0, max: 100 },
    );
    const usageCapPercent = assertFiniteInRange(
      "coins_usage_cap_percent",
      readRequiredSetting(bankSettings, "coins_usage_cap_percent"),
      { min: 0, max: 100 },
    );
    const planBonusPerPiece = assertFiniteInRange(
      "coins_plan_bonus_per_piece",
      readRequiredSetting(bankSettings, "coins_plan_bonus_per_piece"),
      { min: 0 },
    );

    if (!Number.isInteger(planBonusPerPiece)) {
      throw new Error("Regra de Coins inválida: coins_plan_bonus_per_piece");
    }
    if (cashbackCollectorPercent < cashbackBasePercent) {
      throw new Error(
        "Regra de Coins inválida: coins_cashback_collector_percent",
      );
    }
    if (cashbackLegendPercent < cashbackCollectorPercent) {
      throw new Error("Regra de Coins inválida: coins_cashback_legend_percent");
    }

    const resolved = {
      rules: {
        cashbackBasePercent,
        cashbackCollectorPercent,
        cashbackLegendPercent,
        usageCapPercent,
        planBonusPerPiece,
      },
      source: "supabase" as const,
    };

    cachedRules = resolved;
    cacheTimestamp = now;
    return resolved;
  } catch (error) {
    log.error("Erro ao buscar regras de Coins", { error });
    throw error;
  }
}

/**
 * Regras sem a fonte — para leitores que só precisam dos valores.
 * A fonte (banco ou fallback local) sai em fetchCoinsRulesWithSource.
 */
export async function fetchCoinsRules(
  options: { forceRefresh?: boolean } = {},
): Promise<CoinsRules> {
  return (await fetchCoinsRulesWithSource(options)).rules;
}

export function clearCoinsRulesCache() {
  cachedRules = null;
  cacheTimestamp = 0;
}
