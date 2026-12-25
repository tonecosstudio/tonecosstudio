import { useCoinsRules } from "@/hooks/useCoinsRules";
import { useCollectorSettings, useMyCollectorCard } from "@/hooks/useCollector";
import { DEFAULT_COLLECTOR_SETTINGS } from "@/services/collector/collector-settings-service";
import {
  pointsForPiece,
  rankForPoints,
} from "@/services/collector/rank-points";

/** Card, pontos e rank do cliente logado, calculados das peças confirmadas. */
export function useCollectorRank(enabled = true) {
  const card = useMyCollectorCard(enabled);
  const settings = useCollectorSettings().data ?? DEFAULT_COLLECTOR_SETTINGS;
  const coinsRules = useCoinsRules().data?.rules;
  const points = (card.data?.pieces ?? []).reduce(
    (total, piece) => total + pointsForPiece(piece.priceBrl, settings.points),
    0,
  );
  return {
    card,
    settings,
    coinsRules,
    points,
    rank: rankForPoints(points, settings.points),
  };
}
