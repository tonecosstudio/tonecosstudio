import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";

type Cover = {
  id: string;
  name?: string | null;
  coverStorageKey?: string | null;
};

/** Até três capas abertas em leque, como cartas na mão. */
export function CoverFan({ items }: { items: readonly Cover[] }) {
  const gateway = useCatalogGateway();
  return (
    <span className="hr-fan" aria-hidden="true">
      {items.slice(0, 3).map((item) => (
        <span key={item.id}>
          <CanonicalCatalogImage
            src={gateway?.mediaUrl(item.coverStorageKey ?? null) ?? null}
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
