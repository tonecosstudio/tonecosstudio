import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import type { Collection } from "@/services/collections/collection-calendar";

/** Leque com as primeiras peças reveladas, ou cartas lacradas antes disso. */
export function CollectionFan({ collection }: { collection: Collection }) {
  const gateway = useCatalogGateway();
  const art = collection.items
    .filter((item) => item.coverStorageKey)
    .slice(0, 3);
  if (art.length === 0) {
    return (
      <span className="hr-fan hr-fan-sealed" aria-hidden="true">
        <span>?</span>
        <span>?</span>
        <span>?</span>
      </span>
    );
  }
  return (
    <span className="hr-fan" aria-hidden="true">
      {art.map((item) => (
        <span key={item.id}>
          <CanonicalCatalogImage
            src={gateway?.mediaUrl(item.coverStorageKey) ?? null}
            alt=""
            imageClassName="h-full w-full object-cover"
            fallbackLabel=""
            fallbackClassName="hr-no-art"
            fallbackIcon={<b>{item.name?.slice(0, 1) ?? "?"}</b>}
          />
        </span>
      ))}
    </span>
  );
}
