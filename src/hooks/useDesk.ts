import { useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCoinsRules } from "@/hooks/useCoinsRules";
import { useCollectorSettings } from "@/hooks/useCollector";
import { deskErrorText } from "@/hooks/desk-error-text";
import {
  loadCustomerPieces,
  loadDesk,
} from "@/services/admin/desk/desk-service";
import { isDeskExample } from "@/services/admin/desk/example-mode";
import { DEFAULT_COLLECTOR_SETTINGS } from "@/services/collector/collector-settings-service";
import { getAdminCollectorInbox } from "@/services/collector/collector-service";
import {
  cashbackForRank,
  pointsForPiece,
  rankForPoints,
} from "@/services/collector/rank-points";

/**
 * A leitura traz todos os pedidos, e o banco tem cota de tráfego: com o painel
 * aberto ela se repete a cada cinco minutos. Voltar para a aba ou tocar em
 * atualizar busca na hora, e pedido novo também chega por e-mail.
 */
const ORDERS_REFRESH_MS = 5 * 60_000;

/** Pedidos e registros que todas as seções do painel usam. */
export function useDesk() {
  const queryClient = useQueryClient();
  const orders = useQuery({
    queryKey: ["desk-orders"],
    queryFn: loadDesk,
    retry: false,
    staleTime: 30_000,
    refetchInterval: ORDERS_REFRESH_MS,
  });
  const inbox = useQuery({
    queryKey: ["admin-collector-inbox"],
    queryFn: getAdminCollectorInbox,
    retry: false,
    staleTime: 30_000,
  });
  const refresh = () =>
    Promise.all(
      [
        "desk-orders",
        "admin-collector-inbox",
        "my-collector-card",
        "rank-account",
        "rank-order",
        "desk-pieces",
        "desk-coins",
        "desk-customers",
        "desk-customer",
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    );
  return {
    example: isDeskExample(),
    orders,
    list: orders.data ?? [],
    inbox,
    claims:
      inbox.data?.claims.filter((claim) => claim.status === "pending") ?? [],
    requests:
      inbox.data?.requests.filter((request) => request.status === "new") ?? [],
    refresh,
  };
}
export type Desk = ReturnType<typeof useDesk>;

/** Capas pelo endereço do modelo; o cache é o mesmo da conta do cliente. */
export function useCovers(slugs: string[]) {
  const gateway = useCatalogGateway();
  const unique = [...new Set(slugs)];
  const covers = useQueries({
    queries: unique.map((slug) => ({
      queryKey: ["collector-cover", slug],
      queryFn: async () =>
        gateway!.mediaUrl((await gateway!.getModel(slug)).coverStorageKey),
      enabled: gateway !== null,
      staleTime: Infinity,
      retry: false,
    })),
  });
  return (slug: string | undefined) =>
    slug ? (covers[unique.indexOf(slug)]?.data ?? null) : null;
}

/** Rank do cliente com as mesmas regras que ele vê na conta. */
export function useCustomerRank(userId: string) {
  const settings = useCollectorSettings().data ?? DEFAULT_COLLECTOR_SETTINGS;
  const rules = useCoinsRules().data?.rules;
  const pieces = useQuery({
    queryKey: ["desk-pieces", userId],
    queryFn: () => loadCustomerPieces(userId),
    retry: false,
  });
  const points = (pieces.data ?? []).reduce(
    (sum, piece) => sum + pointsForPiece(piece.priceBrl, settings.points),
    0,
  );
  const rank = rankForPoints(points, settings.points);
  return {
    known: pieces.isSuccess,
    pending: pieces.isPending,
    pieces: pieces.data?.length ?? 0,
    points,
    rank,
    cashback: rules ? cashbackForRank(rank, rules) : null,
  };
}

/** Uma ação por vez, com erro em português na própria tela. */
export function useDeskAction(area: "order" | "coins" = "order") {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (reason) {
      setError(deskErrorText(reason, area));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}
