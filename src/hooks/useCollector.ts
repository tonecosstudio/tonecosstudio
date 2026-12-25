import { useQuery } from "@tanstack/react-query";
import {
  DEFAULT_COLLECTOR_SETTINGS,
  fetchCollectorSettings,
} from "@/services/collector/collector-settings-service";
import { getMyCollectorCard } from "@/services/collector/collector-service";

/** Enquanto a leitura não volta (ou falha), valem as regras padrão. */
export function useCollectorSettings() {
  return useQuery({
    queryKey: ["collector-settings"],
    queryFn: fetchCollectorSettings,
    placeholderData: DEFAULT_COLLECTOR_SETTINGS,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function useMyCollectorCard(enabled: boolean) {
  return useQuery({
    queryKey: ["my-collector-card"],
    queryFn: getMyCollectorCard,
    enabled,
    retry: false,
  });
}
