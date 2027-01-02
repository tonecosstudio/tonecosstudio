import { useQuery } from "@tanstack/react-query";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import type { PublicCatalogGateway } from "@/services/catalog/public-catalog-gateway";

type Universe = Awaited<
  ReturnType<PublicCatalogGateway["listCategories"]>
>[number];

const QUERY_KEY = ["home-rank-categories"] as const;

/** O catálogo traz o total como se fosse uma categoria; ela não é um universo. */
const TOTAL_ID = "all";

const universes = (items: readonly Universe[]) =>
  items
    .filter((item) => item.id !== TOTAL_ID && item.count > 0)
    .sort((a, b) => b.count - a.count);

/** Universos do catálogo com peças, do maior para o menor. */
export function useCatalogUniverses({ enabled = true } = {}) {
  const gateway = useCatalogGateway();
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: ({ signal }) => gateway!.listCategories(signal),
    select: universes,
    enabled: enabled && gateway !== null,
    retry: false,
    staleTime: 15 * 60_000,
  });
}
