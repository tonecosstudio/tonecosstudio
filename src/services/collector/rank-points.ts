import type { CoinsRules } from "@/services/coins/coins-rules-service";

/**
 * Ranks de colecionador por PONTOS (decisão do dono, 22/12/2026).
 *
 * Contar só peças igualava quem gastou R$ 1.000 e quem gastou R$ 5.000.
 * Agora cada peça recebida vale um fixo mais um tanto por real. A régua foi
 * calibrada na peça de R$ 300: quem compra nesse valor sobe de rank com o
 * mesmo número de peças de antes (3, 6, 12, 24 e 36).
 *
 * Peça antiga sem valor conhecido conta como `unknownPieceValue`. Peça de
 * coleção entra pelo preço avulso, para o desconto do plano não tirar pontos.
 */
export type RankLetter = "E" | "D" | "C" | "B" | "A" | "S";

export type RankPointsRules = {
  perPiece: number;
  perReal: number;
  unknownPieceValue: number;
  minimum: Record<RankLetter, number>;
};

export const RANK_ORDER: readonly RankLetter[] = ["E", "D", "C", "B", "A", "S"];

/** Valem enquanto as chaves `rank_*` não existem em `system_settings`. */
export const DEFAULT_RANK_POINTS: RankPointsRules = {
  perPiece: 100,
  perReal: 1,
  unknownPieceValue: 300,
  minimum: { E: 0, D: 1200, C: 2400, B: 4800, A: 9600, S: 14400 },
};

export function assertRankPointsRules(rules: RankPointsRules): RankPointsRules {
  const numbers = [
    rules.perPiece,
    rules.perReal,
    rules.unknownPieceValue,
    ...RANK_ORDER.map((letter) => rules.minimum[letter]),
  ];
  const ascending = RANK_ORDER.every(
    (letter, index) =>
      index === 0 ||
      rules.minimum[letter] > rules.minimum[RANK_ORDER[index - 1]],
  );
  if (
    numbers.some((value) => !Number.isFinite(value) || value < 0) ||
    rules.perPiece + rules.perReal <= 0 ||
    !ascending
  ) {
    throw new Error("Regra de ranks inválida");
  }
  return rules;
}

export function pointsForPiece(
  priceBrl: number | null,
  rules: RankPointsRules,
): number {
  const value = priceBrl ?? rules.unknownPieceValue;
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Regra de ranks inválida: valor da peça");
  }
  return Math.floor(rules.perPiece + value * rules.perReal);
}

export function rankForPoints(
  points: number,
  rules: RankPointsRules,
): RankLetter {
  return RANK_ORDER.reduce(
    (current, letter) => (points >= rules.minimum[letter] ? letter : current),
    RANK_ORDER[0],
  );
}

export function nextRank(letter: RankLetter): RankLetter | null {
  return RANK_ORDER[RANK_ORDER.indexOf(letter) + 1] ?? null;
}

/** Os percentuais seguem nas regras de Coins; o rank só escolhe a faixa. */
export function cashbackForRank(letter: RankLetter, rules: CoinsRules): number {
  if (letter === "E") return rules.cashbackBasePercent;
  if (letter === "D" || letter === "C") return rules.cashbackCollectorPercent;
  return rules.cashbackLegendPercent;
}

/**
 * Coins nos pedidos avulsos. Com o cashback em 0% (decisão do dono, 02/01/2027),
 * eles são só o bônus de quem assina coleção, e o site não fala de cashback nem
 * de desconto. Subir o percentual em Regras traz tudo de volta.
 */
export const coinsOnSingleOrders = (rules: CoinsRules | undefined): boolean =>
  rules !== undefined && rules.cashbackLegendPercent > 0;
