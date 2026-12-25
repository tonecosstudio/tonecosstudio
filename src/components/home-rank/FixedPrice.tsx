import { useCollections } from "@/hooks/useCollections";
import { useCollectionPlans } from "@/hooks/useCollectionPlans";
import {
  collectionOffers,
  type Collection,
} from "@/services/collections/collection-calendar";
import { formatMoney } from "./ranks";

export type FixedOffer = { collection: Collection; price: number };

/** O preço fixo de uma peça avulsa, se ela está em uma coleção aberta. */
export function fixedOffer(
  slug: string,
  collections: readonly Collection[],
  general: ReadonlyArray<{ pieces: number; price: number }>,
): FixedOffer | null {
  for (const collection of collections) {
    if (
      collection.state !== "open" ||
      !collection.items.some((item) => item.modelSlug === slug)
    )
      continue;
    const single = collectionOffers(collection, general, 0).find(
      (plan) => plan.pieces === 1,
    );
    if (single) return { collection, price: single.price };
  }
  return null;
}

function useFixedOffers() {
  const collections = useCollections().data ?? [];
  const plans = useCollectionPlans().data?.plans ?? [];
  return (slug: string) => fixedOffer(slug, collections, plans);
}

export function FixedPrice({ slug }: { slug: string }) {
  const offer = useFixedOffers()(slug);
  if (!offer) return null;
  return (
    <span className="hr-fixed">
      Coleção {offer.collection.name}
      {offer.collection.scale ? `, escala ${offer.collection.scale}` : ""}:{" "}
      <b>{formatMoney(offer.price)} no Pix</b>
    </span>
  );
}

/** Total do pedido quando todas as peças têm preço fixo; senão, `null`. */
export function useFixedTotal(
  items: ReadonlyArray<{ slug: string; quantity: number }>,
): { total: number; names: string } | null {
  const offerOf = useFixedOffers();
  const found = items.map((item) => ({ item, offer: offerOf(item.slug) }));
  if (found.length === 0 || found.some(({ offer }) => offer === null))
    return null;
  return {
    total: found.reduce(
      (sum, { item, offer }) => sum + offer!.price * item.quantity,
      0,
    ),
    names: [...new Set(found.map(({ offer }) => offer!.collection.name))].join(
      " e ",
    ),
  };
}
