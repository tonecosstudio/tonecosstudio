import { useQuery } from "@tanstack/react-query";
import { useCoinsRules } from "@/hooks/useCoinsRules";
import { useCollectionPlans } from "@/hooks/useCollectionPlans";
import {
  collectionOffers,
  type Collection,
  type CollectionOffer,
} from "@/services/collections/collection-calendar";
import {
  getMyCollections,
  listCollections,
} from "@/services/collections/collections-service";

export const useCollections = () =>
  useQuery({
    queryKey: ["collections"],
    queryFn: listCollections,
    staleTime: 60_000,
    retry: false,
  });

export const useMyCollections = (enabled = true) =>
  useQuery({
    queryKey: ["my-collections"],
    queryFn: getMyCollections,
    enabled,
    retry: false,
  });

/** Planos à venda de uma coleção, com o bônus de Coins em vigor. */
export function useOffers(collection: Collection | undefined): {
  offers: CollectionOffer[];
  failed: boolean;
} {
  const plans = useCollectionPlans();
  const bonus = useCoinsRules().data?.rules.planBonusPerPiece ?? 0;
  return {
    offers: collection
      ? collectionOffers(collection, plans.data?.plans ?? [], bonus)
      : [],
    failed: plans.isError && !collection?.prices,
  };
}
