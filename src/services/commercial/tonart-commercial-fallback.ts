/**
 * TONART — fallback comercial local (TEMPORÁRIO, SEM SUPABASE).
 *
 * Única fonte local temporária dos valores comerciais novos da TONART,
 * versionada em `tonart-commercial-fallback.json` (mesmos valores de
 * `docs/TONART-COMMERCIAL-SETTINGS.sql`, decisão do dono 06/12/2026).
 * Segue o padrão dos manifestos JSON do projeto
 * (`home-featured-models.json`, `approved-testimonials.json`): dado
 * versionado, nunca constante espalhada em componente.
 *
 * Ordem de leitura (nunca invertida): o Supabase `system_settings`
 * continua sendo a fonte oficial. Os serviços tentam o banco primeiro e
 * só usam este manifesto quando as chaves ainda não existem no banco ou
 * a leitura falha. Valor presente no banco, mesmo que diferente daqui,
 * sempre vence. Valor presente mas inválido continua falhando fechado —
 * o fallback não mascara dado corrompido.
 *
 * O manifesto também é validado (falha fechada): qualquer valor fora do
 * formato ou inconsistente impede o uso do fallback em vez de publicar
 * um número errado. Caminho de volta ao Supabase: aplicar o SQL ou
 * preencher em Admin > Configurações — o banco vence automaticamente,
 * sem mudar código. Ver `docs/TONART-HOME-MIGRATION.md` (Fase 3).
 */

import { TONART_PLAN_PIECE_COUNTS } from "./tonart-commerce-rules";
import manifest from "./tonart-commercial-fallback.json";

export type CommercialRulesSource = "supabase" | "local-fallback";

export const SUPPORTED_FALLBACK_MANIFEST_VERSION = 1;

/** Chaves de system_settings cobertas pelo fallback (entrada escalonada). */
export const FALLBACK_DEPOSIT_TIER_KEYS = [
  "deposit_tier_1_max_price",
  "deposit_tier_1_amount",
  "deposit_tier_2_max_price",
  "deposit_tier_2_amount",
  "deposit_tier_3_amount",
] as const;

/** Chaves de system_settings cobertas pelo fallback (regras de Coins). */
export const FALLBACK_COINS_KEYS = [
  "coins_cashback_base_percent",
  "coins_cashback_collector_percent",
  "coins_cashback_legend_percent",
  "coins_usage_cap_percent",
  "coins_plan_bonus_per_piece",
] as const;

export const FALLBACK_SYSTEM_SETTING_KEYS = [
  ...FALLBACK_DEPOSIT_TIER_KEYS,
  ...FALLBACK_COINS_KEYS,
] as const;

export type AkatsukiPlanId = "avulso" | "trimestral" | "semestral" | "completa";

export interface AkatsukiPlan {
  plan: AkatsukiPlanId;
  pieces: number;
  price: number;
  pricePerPiece: number;
  bonusCoins: number;
}

export interface LocalFallbackPaymentRules {
  depositMethods: readonly string[];
  remainderMethods: readonly string[];
  settlementDaysAfterReady: number;
  forfeitConvertsToCoins: boolean;
}

export type ShowcaseUniverse = "marvel" | "dc" | "games";

export interface ShowcaseEntry {
  character: string;
  universe: ShowcaseUniverse;
  /** Valor da peça sem frete (SSOT: direct do Instagram). */
  price: number;
  /** Escala só quando confirmada (ex.: Mulher Maravilha 1/8). */
  scale?: string;
  heightCm?: number;
}

export interface LocalFallbackManifest {
  version: number;
  systemSettings: ReadonlyMap<string, number>;
  payment: LocalFallbackPaymentRules;
  akatsukiScale: string;
  akatsukiPieces: number;
  akatsukiPlans: readonly AkatsukiPlan[];
  showcase: readonly ShowcaseEntry[];
}

function invalid(reason: string): Error {
  return new Error(`Fallback comercial local inválido: ${reason}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readManifestNumber(
  record: Record<string, unknown>,
  key: string,
): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw invalid(key);
  }
  return value;
}

function readManifestPercent(
  record: Record<string, unknown>,
  key: string,
): number {
  const value = readManifestNumber(record, key);
  if (value < 0 || value > 100) {
    throw invalid(key);
  }
  return value;
}

function readManifestStringArray(
  record: Record<string, unknown>,
  key: string,
): readonly string[] {
  const value = record[key];
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((item) => typeof item !== "string" || item.length === 0)
  ) {
    throw invalid(key);
  }
  return value as string[];
}

/**
 * Valida o manifesto cru (JSON) e devolve a forma tipada. Falha fechada:
 * qualquer campo ausente, com tipo errado ou inconsistente lança erro em
 * vez de publicar um valor. Exportado para teste direto da validação.
 */
export function parseLocalFallbackManifest(
  raw: unknown,
): LocalFallbackManifest {
  if (!isRecord(raw)) {
    throw invalid("manifesto");
  }
  if (raw.version !== SUPPORTED_FALLBACK_MANIFEST_VERSION) {
    throw invalid("version");
  }
  if (raw.status !== "TEMPORÁRIO SEM SUPABASE") {
    throw invalid("status");
  }
  if (!isRecord(raw.systemSettings)) {
    throw invalid("systemSettings");
  }
  const settings = new Map<string, number>();
  for (const key of FALLBACK_SYSTEM_SETTING_KEYS) {
    settings.set(key, readManifestNumber(raw.systemSettings, key));
  }

  const tier1MaxPrice = settings.get("deposit_tier_1_max_price") ?? 0;
  const tier1Amount = settings.get("deposit_tier_1_amount") ?? 0;
  const tier2MaxPrice = settings.get("deposit_tier_2_max_price") ?? 0;
  const tier2Amount = settings.get("deposit_tier_2_amount") ?? 0;
  const tier3Amount = settings.get("deposit_tier_3_amount") ?? 0;
  if (tier1MaxPrice <= 0 || tier2MaxPrice <= tier1MaxPrice) {
    throw invalid("deposit_tier_1_max_price");
  }
  if (
    tier1Amount < 0 ||
    tier1Amount > tier1MaxPrice ||
    tier2Amount < 0 ||
    tier2Amount > tier2MaxPrice ||
    tier3Amount < 0 ||
    tier3Amount > tier2MaxPrice
  ) {
    throw invalid("deposit_tier_2_amount");
  }

  const cashbackBasePercent = readManifestPercent(
    raw.systemSettings,
    "coins_cashback_base_percent",
  );
  const cashbackCollectorPercent = readManifestPercent(
    raw.systemSettings,
    "coins_cashback_collector_percent",
  );
  const cashbackLegendPercent = readManifestPercent(
    raw.systemSettings,
    "coins_cashback_legend_percent",
  );
  readManifestPercent(raw.systemSettings, "coins_usage_cap_percent");
  const planBonusPerPiece = readManifestNumber(
    raw.systemSettings,
    "coins_plan_bonus_per_piece",
  );
  if (!Number.isInteger(planBonusPerPiece) || planBonusPerPiece < 0) {
    throw invalid("coins_plan_bonus_per_piece");
  }
  if (
    cashbackCollectorPercent < cashbackBasePercent ||
    cashbackLegendPercent < cashbackCollectorPercent
  ) {
    throw invalid("coins_cashback_collector_percent");
  }

  if (!isRecord(raw.payment)) {
    throw invalid("payment");
  }
  const settlementDaysAfterReady = readManifestNumber(
    raw.payment,
    "settlementDaysAfterReady",
  );
  if (
    !Number.isInteger(settlementDaysAfterReady) ||
    settlementDaysAfterReady < 1
  ) {
    throw invalid("settlementDaysAfterReady");
  }
  if (raw.payment.forfeitConvertsToCoins !== true) {
    throw invalid("forfeitConvertsToCoins");
  }
  const payment: LocalFallbackPaymentRules = {
    depositMethods: readManifestStringArray(raw.payment, "depositMethods"),
    remainderMethods: readManifestStringArray(raw.payment, "remainderMethods"),
    settlementDaysAfterReady,
    forfeitConvertsToCoins: true,
  };

  if (!isRecord(raw.collections) || !isRecord(raw.collections.akatsuki)) {
    throw invalid("collections.akatsuki");
  }
  const akatsuki = raw.collections.akatsuki;
  if (akatsuki.scale !== "1/10") {
    throw invalid("collections.akatsuki.scale");
  }
  if (akatsuki.pieces !== 12) {
    throw invalid("collections.akatsuki.pieces");
  }
  if (!Array.isArray(akatsuki.plans) || akatsuki.plans.length !== 4) {
    throw invalid("collections.akatsuki.plans");
  }
  const planIds: AkatsukiPlanId[] = [
    "avulso",
    "trimestral",
    "semestral",
    "completa",
  ];
  const plans: AkatsukiPlan[] = akatsuki.plans.map((entry, index) => {
    if (!isRecord(entry) || entry.plan !== planIds[index]) {
      throw invalid("collections.akatsuki.plans");
    }
    const pieces = entry.pieces;
    if (
      typeof pieces !== "number" ||
      !TONART_PLAN_PIECE_COUNTS.includes(
        pieces as (typeof TONART_PLAN_PIECE_COUNTS)[number],
      )
    ) {
      throw invalid("collections.akatsuki.plans");
    }
    const price = entry.price;
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
      throw invalid("collections.akatsuki.plans");
    }
    const bonusCoins = entry.bonusCoins;
    if (typeof bonusCoins !== "number" || !Number.isInteger(bonusCoins)) {
      throw invalid("collections.akatsuki.plans");
    }
    const expectedBonus = pieces === 1 ? 0 : pieces * planBonusPerPiece;
    if (bonusCoins !== expectedBonus) {
      throw invalid("collections.akatsuki.plans");
    }
    return {
      plan: entry.plan as AkatsukiPlanId,
      pieces,
      price,
      pricePerPiece: price / pieces,
      bonusCoins,
    };
  });

  if (!Array.isArray(raw.showcase) || raw.showcase.length !== 8) {
    throw invalid("showcase");
  }
  const showcaseUniverses: ShowcaseUniverse[] = ["marvel", "dc", "games"];
  const showcase: ShowcaseEntry[] = raw.showcase.map((entry) => {
    if (!isRecord(entry)) throw invalid("showcase");
    if (typeof entry.character !== "string" || entry.character.trim() === "") {
      throw invalid("showcase");
    }
    if (
      typeof entry.universe !== "string" ||
      !showcaseUniverses.includes(entry.universe as ShowcaseUniverse)
    ) {
      throw invalid("showcase");
    }
    if (
      typeof entry.price !== "number" ||
      !Number.isFinite(entry.price) ||
      entry.price <= 0
    ) {
      throw invalid("showcase");
    }
    if (
      entry.scale !== undefined &&
      (typeof entry.scale !== "string" || entry.scale.trim() === "")
    ) {
      throw invalid("showcase");
    }
    if (
      entry.heightCm !== undefined &&
      (typeof entry.heightCm !== "number" ||
        !Number.isFinite(entry.heightCm) ||
        entry.heightCm <= 0)
    ) {
      throw invalid("showcase");
    }
    return {
      character: entry.character,
      universe: entry.universe as ShowcaseUniverse,
      price: entry.price,
      ...(typeof entry.scale === "string" ? { scale: entry.scale } : {}),
      ...(typeof entry.heightCm === "number"
        ? { heightCm: entry.heightCm }
        : {}),
    };
  });

  return {
    version: SUPPORTED_FALLBACK_MANIFEST_VERSION,
    systemSettings: settings,
    payment,
    akatsukiScale: "1/10",
    akatsukiPieces: 12,
    akatsukiPlans: plans,
    showcase,
  };
}

let cachedManifest: LocalFallbackManifest | null = null;

function getLocalFallbackManifest(): LocalFallbackManifest {
  if (!cachedManifest) {
    cachedManifest = parseLocalFallbackManifest(manifest);
  }
  return cachedManifest;
}

/** Mapa `system_settings` do fallback, no mesmo formato lido do banco. */
export function getLocalFallbackSettings(): ReadonlyMap<string, unknown> {
  return getLocalFallbackManifest().systemSettings;
}

/** Planos da coleção Akatsuki 1/10 (avulso, trimestral, semestral, completa). */
export function getLocalFallbackAkatsukiPlans(): readonly AkatsukiPlan[] {
  return getLocalFallbackManifest().akatsukiPlans;
}

/** Regras de pagamento da pré-venda (entrada só Pix, restante antes do envio). */
export function getLocalFallbackPaymentRules(): LocalFallbackPaymentRules {
  return getLocalFallbackManifest().payment;
}

/** Vitrine Arcade: os 8 modelos em destaque, com preço sem frete (SSOT). */
export function getLocalFallbackShowcase(): readonly ShowcaseEntry[] {
  return getLocalFallbackManifest().showcase;
}
