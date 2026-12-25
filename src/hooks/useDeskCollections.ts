import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  loadCollectionDeliveries,
  loadDeskCollections,
  type DeskDelivery,
} from "@/services/admin/desk/collections-desk-service";
import { addMonths, monthOf } from "@/services/collections/collection-calendar";

/** Tudo que muda na tela quando uma coleção ou entrega muda. */
export const COLLECTION_KEYS = [
  "desk-collections",
  "desk-deliveries",
  "collections",
  "my-collections",
  "my-collector-card",
  "admin-collector-inbox",
  "rank-account",
];

export function useDeskCollections(enabled = true) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["desk-collections"],
    queryFn: loadDeskCollections,
    enabled,
    retry: false,
    staleTime: 30_000,
  });
  return {
    query,
    list: query.data ?? [],
    /** O banco ainda não tem as funções do calendário. */
    missing: query.data === null,
    refresh: () =>
      Promise.all(
        COLLECTION_KEYS.map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  };
}

const NONE: DeskDelivery[] = [];
/** Todas as peças assinadas, de dois anos atrás até dois à frente. */
export function useDeskDeliveries(): DeskDelivery[] {
  const now = monthOf(new Date());
  const query = useQuery({
    queryKey: ["desk-deliveries", "all"],
    queryFn: () =>
      loadCollectionDeliveries(addMonths(now, -24), addMonths(now, 24)),
    retry: false,
    staleTime: 30_000,
  });
  return query.data ?? NONE;
}
