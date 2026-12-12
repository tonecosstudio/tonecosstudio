/**
 * Hook da conta real da Minha Conta (Nova Home).
 *
 * Segue o padrão do `useCoinsRules`: React Query, 5 min de `staleTime`,
 * sem refetch ao trocar de janela. A consulta nunca rejeita por estado
 * esperado — `loadRealTonecosAccount` devolve `logged-out`,
 * `unavailable` ou `error` como resultado, e a página mostra o exemplo
 * com o aviso certo em cada caso.
 */

import { useQuery } from "@tanstack/react-query";
import {
  loadRealTonecosAccount,
  type RealTonecosAccountResult,
} from "@/services/account/tonart-real-account";

export type { RealTonecosAccountResult };

export function useRealTonecosAccount() {
  return useQuery<RealTonecosAccountResult>({
    queryKey: ["tonart-real-account"],
    queryFn: () => loadRealTonecosAccount(),
    staleTime: 5 * 60 * 1000, // 5 minutos
    gcTime: 10 * 60 * 1000, // 10 minutos (garbage collection time)
    refetchOnWindowFocus: false,
    retry: false,
  });
}
