import { useQuery } from "@tanstack/react-query";
import { isTonecosLocalPreviewEnabled } from "@/services/customer/tonecos-account-service";
import {
  CARD_PRESETS,
  fetchCardRules,
  type CardRules,
} from "@/services/pricing/card-price";

export const CARD_RULES_QUERY = ["card-rules"];
export function useCardRules() {
  return useQuery<CardRules | null>({
    queryKey: CARD_RULES_QUERY,
    queryFn: async () => {
      if (import.meta.env.DEV && isTonecosLocalPreviewEnabled()) {
        const { fixed, rates } = CARD_PRESETS[0];
        return { visible: true, fixed, rates };
      }
      return fetchCardRules();
    },
    staleTime: 5 * 60_000,
  });
}
