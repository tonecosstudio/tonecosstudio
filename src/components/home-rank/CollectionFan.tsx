import type { Collection } from "@/services/collections/collection-calendar";
import { CoverFan } from "./CoverFan";

/** Leque com as primeiras peças reveladas, ou cartas lacradas antes disso. */
export function CollectionFan({ collection }: { collection: Collection }) {
  const art = collection.items.filter((item) => item.coverStorageKey);
  if (art.length === 0) {
    return (
      <span className="hr-fan hr-fan-sealed" aria-hidden="true">
        <span>?</span>
        <span>?</span>
        <span>?</span>
      </span>
    );
  }
  return <CoverFan items={art} />;
}
