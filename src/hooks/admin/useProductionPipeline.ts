import { useQuery, useQueryClient } from "@tanstack/react-query";

import { PRODUCTION_STAGE_LABELS, PRODUCTION_STAGE_ORDER } from "@/config/production-stages";
import { fetchProductionQueue } from "@/services/admin/production/production-service";
import type { ProductionFilters } from "@/types/production";

export const STAGE_LABELS = PRODUCTION_STAGE_LABELS;
export const STAGE_ORDER = PRODUCTION_STAGE_ORDER;

interface UseProductionPipelineQueueOptions {
  enabled?: boolean;
}

export function useProductionPipelineQueue(
  filters: ProductionFilters,
  options: UseProductionPipelineQueueOptions = {}
) {
  return useQuery({
    queryKey: ["production-queue", filters],
    queryFn: () => fetchProductionQueue(filters, { page: 1, pageSize: 1000 }),
    enabled: options.enabled,
  });
}

export function useInvalidateProductionQueries() {
  const queryClient = useQueryClient();

  return () => {
    void queryClient.invalidateQueries({ queryKey: ["production-queue"] });
    void queryClient.invalidateQueries({ queryKey: ["production-metrics"] });
  };
}
