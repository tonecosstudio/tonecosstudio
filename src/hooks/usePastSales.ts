import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { viewPastSales } from "@/services/admin/desk/past-sales";
import { loadPastSales } from "@/services/admin/desk/past-sales-service";

const KEY = ["desk-past-sales"];

/** Clientes e pedidos de antes do site, já cruzados. */
export function usePastSales() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: loadPastSales,
    retry: false,
    staleTime: 60_000,
  });
  const views = useMemo(
    () => viewPastSales(query.data ?? { customers: [], orders: [] }),
    [query.data],
  );
  return {
    query,
    views,
    refresh: () => client.invalidateQueries({ queryKey: KEY }),
  };
}
