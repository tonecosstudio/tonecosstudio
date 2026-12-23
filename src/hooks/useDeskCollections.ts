import { useQuery, useQueryClient } from "@tanstack/react-query";
import { loadDeskCollections } from "@/services/admin/desk/collections-desk-service";

/** Tudo que muda na tela quando uma coleção ou entrega muda. */
export const COLLECTION_KEYS = ["desk-collections", "desk-deliveries", "collections", "my-collections", "my-collector-card", "admin-collector-inbox", "rank-account"];

export function useDeskCollections(enabled = true) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["desk-collections"], queryFn: loadDeskCollections, enabled, retry: false, staleTime: 30_000 });
  return {
    query,
    list: query.data ?? [],
    /** O banco ainda não tem as funções do calendário. */
    missing: query.data === null,
    refresh: () => Promise.all(COLLECTION_KEYS.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  };
}
