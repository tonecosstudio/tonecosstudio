import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCollectorSettings } from "@/hooks/useCollector";
import type { Desk } from "@/hooks/useDesk";
import { viewCustomers } from "@/services/admin/desk/customers";
import { DEFAULT_COLLECTOR_SETTINGS } from "@/services/collector/collector-settings-service";
import { loadDeskCustomers } from "@/services/admin/desk/customers-service";

/** Clientes já cruzados com os pedidos. A leitura é uma só para o painel todo. */
export function useDeskCustomers(desk: Desk) {
  const query = useQuery({ queryKey: ["desk-customers"], queryFn: loadDeskCustomers, retry: false, staleTime: 60_000 });
  const points = (useCollectorSettings().data ?? DEFAULT_COLLECTOR_SETTINGS).points;
  const customers = query.data?.customers;
  const views = useMemo(() => viewCustomers(customers ?? [], desk.list, points), [customers, desk.list, points]);
  return { query, views, complete: query.data?.complete ?? true };
}
export type DeskCustomers = ReturnType<typeof useDeskCustomers>;
