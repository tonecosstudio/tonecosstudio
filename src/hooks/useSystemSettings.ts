import { useQuery } from "@tanstack/react-query";
import {
  readSystemSettings,
  
  
  type SystemSettings,
} from "@/services/system/system-settings-service";

export type { SystemSettings } from "@/services/system/system-settings-service";

export function useSystemSettings(options: { enabled?: boolean } = {}) {
  return useQuery({
    enabled: options.enabled ?? true,
    queryKey: ["system-settings"],
    queryFn: readSystemSettings,
    staleTime: 1 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}



export async function fetchSystemSettings(): Promise<SystemSettings> {
  return readSystemSettings();
}


