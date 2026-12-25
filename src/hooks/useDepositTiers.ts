import { useQuery } from "@tanstack/react-query";
import {
  fetchDepositTiers,
  standardDepositTiers,
} from "@/services/pricing/deposit-tiers";

/** Faixas de entrada para mostrar. Se a leitura falha, valem as padrão. */
export function useDepositTiers() {
  const { data, isError } = useQuery({
    queryKey: ["deposit-tiers"],
    queryFn: fetchDepositTiers,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  return data ?? (isError ? standardDepositTiers() : undefined);
}
