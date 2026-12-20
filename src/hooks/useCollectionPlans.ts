/**
 * Hook para usar os planos de coleção da vitrine (SSOT).
 * Atualiza automaticamente quando as configurações mudam.
 */

import { useQuery } from "@tanstack/react-query";
import {
  fetchCollectionPlansWithSource,
  type CollectionPlansResult,
} from "@/services/pricing/collection-plans-service";

export function useCollectionPlans() {
  return useQuery<CollectionPlansResult>({
    queryKey: ["collection-plans"],
    queryFn: () => fetchCollectionPlansWithSource(),
    staleTime: 5 * 60 * 1000, // 5 minutos
    gcTime: 10 * 60 * 1000, // 10 minutos (garbage collection time)
    refetchOnWindowFocus: false,
  });
}
