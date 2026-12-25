import { useQueries, useQuery } from "@tanstack/react-query";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCollectorRank } from "@/hooks/useCollectorRank";
import type { CollectorSession } from "@/hooks/useCollectorSession";
import {
  loadRealTonecosAccount,
  type RealTonecosAccount,
} from "@/services/account/tonart-real-account";
import {
  EXAMPLE_COVERS,
  exampleAccount,
} from "@/services/collector/account-example";
import {
  getMyOrderProgress,
  type CollectorPiece,
} from "@/services/collector/collector-service";
import { pointsForPiece } from "@/services/collector/rank-points";
import {
  getMyTonecosProfile,
  isTonecosLocalPreviewEnabled,
} from "@/services/customer/tonecos-account-service";

export type ShelfPiece = CollectorPiece & {
  points: number;
  image: string | null;
};

/** Tudo que a área do cliente mostra, reunido uma vez para todas as seções. */
export function useAccountData(session: CollectorSession) {
  const example = import.meta.env.DEV && isTonecosLocalPreviewEnabled();
  const collector = useCollectorRank();
  const gateway = useCatalogGateway();
  const account = useQuery<RealTonecosAccount>({
    queryKey: ["rank-account", session.id],
    queryFn: async () => {
      if (example) return exampleAccount();
      const result = await loadRealTonecosAccount();
      if (result.status !== "real") throw new Error(result.status);
      // Etapa informada no painel; sem a tabela no banco, segue o que já veio.
      const progress = new Map(
        (await getMyOrderProgress().catch(() => [])).map((item) => [
          item.quoteId,
          item,
        ]),
      );
      return {
        ...result.account,
        orders: result.account.orders.map((order) => {
          const own = progress.get(order.id);
          return own
            ? {
                ...order,
                currentStage: own.stage,
                trackingCode: own.trackingCode,
                trackingCarrier: own.trackingCarrier,
              }
            : order;
        }),
      };
    },
    retry: false,
    staleTime: 60_000,
  });
  const profile = useQuery({
    queryKey: ["quote-profile", session.id],
    queryFn: getMyTonecosProfile,
    retry: false,
  });

  const pieces = collector.card.data?.pieces ?? [];
  const slugs = [
    ...new Set(
      [
        ...pieces.map((piece) => piece.modelSlug),
        ...(account.data?.orders ?? []).map((order) => order.items[0]?.slug),
      ].filter((slug): slug is string => Boolean(slug)),
    ),
  ];
  const covers = useQueries({
    queries: slugs.map((slug) => ({
      queryKey: ["collector-cover", slug],
      queryFn: async () =>
        gateway!.mediaUrl((await gateway!.getModel(slug)).coverStorageKey),
      enabled: gateway !== null,
      staleTime: Infinity,
      retry: false,
    })),
  });
  const coverOf = (slug: string | null | undefined) =>
    slug ? (covers[slugs.indexOf(slug)]?.data ?? null) : null;

  const shelf: ShelfPiece[] = pieces.map((piece) => ({
    ...piece,
    points: pointsForPiece(piece.priceBrl, collector.settings.points),
    image: piece.exampleImage ?? coverOf(piece.modelSlug),
  }));
  return {
    ...collector,
    session,
    example,
    account,
    profile,
    shelf,
    orderCover: (id: string) =>
      example
        ? (EXAMPLE_COVERS[id] ?? null)
        : coverOf(
            account.data?.orders.find((order) => order.id === id)?.items[0]
              ?.slug,
          ),
    memberSince: pieces
      .flatMap((piece) => piece.receivedOn?.slice(0, 4) ?? [])
      .sort()[0],
  };
}

export type AccountData = ReturnType<typeof useAccountData>;
