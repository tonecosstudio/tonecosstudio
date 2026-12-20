import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  fetchPricingTiersWithStats,
  getDefaultPricingTier,
  getPricingTier,
  listActivePricingTiers,
  propagateTierPricing,
} from "@/services/pricing/pricing-tiers-service";

export { fetchPricingTiersWithStats } from "@/services/pricing/pricing-tiers-service";

export const pricingTiersKeys = {
  all: ["pricing-tiers"] as const,
  lists: () => [...pricingTiersKeys.all, "list"] as const,
  list: (filters?: string) => [...pricingTiersKeys.lists(), filters] as const,
  details: () => [...pricingTiersKeys.all, "detail"] as const,
  detail: (id: string) => [...pricingTiersKeys.details(), id] as const,
  stats: () => [...pricingTiersKeys.all, "stats"] as const,
  active: () => [...pricingTiersKeys.all, "active"] as const,
};

export function usePricingTiers() {
  return useQuery({
    queryKey: pricingTiersKeys.stats(),
    queryFn: fetchPricingTiersWithStats,
    staleTime: 2 * 60 * 1000,
  });
}

export function useActivePricingTiers() {
  return useQuery({
    queryKey: pricingTiersKeys.active(),
    queryFn: listActivePricingTiers,
    staleTime: 2 * 60 * 1000,
  });
}

export function usePricingTier(tierId: string | null | undefined) {
  return useQuery({
    queryKey: pricingTiersKeys.detail(tierId || ""),
    queryFn: async () => {
      if (!tierId) return null;
      return getPricingTier(tierId);
    },
    enabled: !!tierId,
    staleTime: 2 * 60 * 1000,
  });
}

export function useDefaultPricingTier() {
  return useQuery({
    queryKey: [...pricingTiersKeys.all, "default"],
    queryFn: getDefaultPricingTier,
    staleTime: 5 * 60 * 1000,
  });
}

export function usePropagateTierPricing() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: propagateTierPricing,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: pricingTiersKeys.all });
      queryClient.invalidateQueries({ queryKey: ["collections"] });

      const message =
        result.failed_count > 0
          ? `${result.updated_count} colecoes atualizadas, ${result.failed_count} falharam.`
          : `${result.updated_count} colecoes atualizadas com sucesso.`;

      toast({
        title: "Precos propagados",
        description: message,
        variant: result.failed_count > 0 ? "destructive" : "default",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao propagar precos",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}
