import { useQuery } from "@tanstack/react-query";
import {
  fetchEstimatedProductionCompletion,
  fetchProductionBlockInfo,
} from "@/services/admin/production/blocked-production-service";

export function useProductionBlockInfo(productionQueueId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["production-block-info", productionQueueId],
    queryFn: () => fetchProductionBlockInfo(productionQueueId),
    enabled,
  });
}

export function useEstimatedProductionCompletion(productionQueueId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["production-estimated-completion", productionQueueId],
    queryFn: () => fetchEstimatedProductionCompletion(productionQueueId),
    enabled,
  });
}
