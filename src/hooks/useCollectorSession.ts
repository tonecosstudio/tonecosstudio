import { useQuery } from "@tanstack/react-query";
import {
  getMyTonecosProfile,
  getTonecosCurrentUser,
} from "@/services/customer/tonecos-account-service";

export type CollectorSession = {
  id: string;
  email: string | null;
  name: string;
};

/** Cliente logado (ou `null`). O nome vem do perfil; sem ele, fica vazio. */
export function useCollectorSession(enabled = true) {
  return useQuery<CollectorSession | null>({
    queryKey: ["collector-session"],
    queryFn: async () => {
      const user = await getTonecosCurrentUser();
      if (!user) return null;
      const profile = await getMyTonecosProfile();
      return { ...user, name: profile.full_name?.trim() ?? "" };
    },
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}
