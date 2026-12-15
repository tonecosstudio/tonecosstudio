/**
 * Hook para usar as regras TONART Coins (SSOT).
 * Atualiza automaticamente quando as configurações mudam.
 *
 * O dado inclui a fonte das regras ("supabase" ou "local-fallback"):
 * quem exibe valores comerciais avisa quando a fonte é o fallback
 * local temporário, nunca o banco.
 */

import { useQuery } from "@tanstack/react-query";
import {
  fetchCoinsRulesWithSource,
  type CoinsRules,
  type CommercialRulesSource,
} from "@/services/coins/coins-rules-service";

export {
  calculateCoinsForOrder,
  levelForPiecesReceived,
  nextLevelForPiecesReceived,
} from "@/services/coins/coins-rules-service";

export type { CoinsRules, CommercialRulesSource };

export type CoinsRulesWithSource = {
  rules: CoinsRules;
  source: CommercialRulesSource;
};

export function useCoinsRules() {
  return useQuery<CoinsRulesWithSource>({
    queryKey: ["coins-rules"],
    queryFn: () => fetchCoinsRulesWithSource(),
    staleTime: 5 * 60 * 1000, // 5 minutos
    gcTime: 10 * 60 * 1000, // 10 minutos (garbage collection time)
    refetchOnWindowFocus: false,
  });
}
