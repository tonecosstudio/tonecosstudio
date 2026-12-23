import { supabase } from "@/integrations/supabase/client";
import { log } from "@/lib/logger";
import {
  assertRankPointsRules,
  DEFAULT_RANK_POINTS,
  RANK_ORDER,
  type RankPointsRules,
} from "./rank-points";
import {
  DEFAULT_COLLECTION_PAYMENT,
  type CollectionPaymentRules,
} from "./collection-payment";

/**
 * Regras de rank e de pagamento das coleções, em `system_settings`.
 * O banco vence chave a chave; o que ainda não existe lá usa o padrão.
 * Valor presente e inválido falha: o padrão não esconde dado corrompido.
 */
export type CollectorSettings = {
  points: RankPointsRules;
  payment: CollectionPaymentRules;
};

export const COLLECTOR_SETTING_KEYS = [
  "rank_points_per_piece",
  "rank_points_per_real",
  "rank_unknown_piece_value",
  "rank_min_points_d",
  "rank_min_points_c",
  "rank_min_points_b",
  "rank_min_points_a",
  "rank_min_points_s",
  "collection_payment_monthly_enabled",
  "collection_payment_full_enabled",
  "collection_full_discount_percent",
] as const;

export type CollectorSettingKey = (typeof COLLECTOR_SETTING_KEYS)[number];

export function buildCollectorSettings(
  values: ReadonlyMap<string, string>,
): CollectorSettings {
  const number = (key: CollectorSettingKey, fallback: number) => {
    const raw = values.get(key);
    if (raw === undefined) return fallback;
    const parsed = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(parsed) || parsed < 0) {
      throw new Error(`Configuração inválida: ${key}`);
    }
    return parsed;
  };
  const flag = (key: CollectorSettingKey, fallback: boolean) => {
    const raw = values.get(key);
    if (raw === undefined) return fallback;
    if (raw !== "true" && raw !== "false") {
      throw new Error(`Configuração inválida: ${key}`);
    }
    return raw === "true";
  };
  const defaults = DEFAULT_RANK_POINTS;
  const payment: CollectionPaymentRules = {
    monthlyEnabled: flag(
      "collection_payment_monthly_enabled",
      DEFAULT_COLLECTION_PAYMENT.monthlyEnabled,
    ),
    fullEnabled: flag(
      "collection_payment_full_enabled",
      DEFAULT_COLLECTION_PAYMENT.fullEnabled,
    ),
    fullDiscountPercent: number(
      "collection_full_discount_percent",
      DEFAULT_COLLECTION_PAYMENT.fullDiscountPercent,
    ),
  };
  if (
    payment.fullDiscountPercent >= 100 ||
    (!payment.monthlyEnabled && !payment.fullEnabled)
  ) {
    throw new Error("Configuração inválida: pagamento das coleções");
  }
  return {
    points: assertRankPointsRules({
      perPiece: number("rank_points_per_piece", defaults.perPiece),
      perReal: number("rank_points_per_real", defaults.perReal),
      unknownPieceValue: number(
        "rank_unknown_piece_value",
        defaults.unknownPieceValue,
      ),
      minimum: {
        E: 0,
        D: number("rank_min_points_d", defaults.minimum.D),
        C: number("rank_min_points_c", defaults.minimum.C),
        B: number("rank_min_points_b", defaults.minimum.B),
        A: number("rank_min_points_a", defaults.minimum.A),
        S: number("rank_min_points_s", defaults.minimum.S),
      },
    }),
    payment,
  };
}

export const DEFAULT_COLLECTOR_SETTINGS = buildCollectorSettings(new Map());

export async function fetchCollectorSettings(): Promise<CollectorSettings> {
  const { data, error } = await supabase
    .from("system_settings")
    .select("key, value")
    .in("key", [...COLLECTOR_SETTING_KEYS]);
  if (error) {
    log.warn("Regras de rank: leitura do banco falhou, usando o padrão", {
      error: error.message,
    });
    return DEFAULT_COLLECTOR_SETTINGS;
  }
  return buildCollectorSettings(
    new Map((data ?? []).map((row) => [row.key, String(row.value)])),
  );
}

/** Formato que o painel edita e grava de volta nas mesmas chaves. */
export function toSettingValues(
  settings: CollectorSettings,
): Record<CollectorSettingKey, string> {
  const { points, payment } = settings;
  const minimum = Object.fromEntries(
    RANK_ORDER.map((letter) => [letter, String(points.minimum[letter])]),
  );
  return {
    rank_points_per_piece: String(points.perPiece),
    rank_points_per_real: String(points.perReal),
    rank_unknown_piece_value: String(points.unknownPieceValue),
    rank_min_points_d: minimum.D,
    rank_min_points_c: minimum.C,
    rank_min_points_b: minimum.B,
    rank_min_points_a: minimum.A,
    rank_min_points_s: minimum.S,
    collection_payment_monthly_enabled: String(payment.monthlyEnabled),
    collection_payment_full_enabled: String(payment.fullEnabled),
    collection_full_discount_percent: String(payment.fullDiscountPercent),
  };
}
