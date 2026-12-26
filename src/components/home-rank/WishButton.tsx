import { Heart } from "lucide-react";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import type { PublicCatalogModel } from "@/services/catalog/public-catalog-gateway";
import { toggleWish, useWishes } from "./wishes";

/** Coração que põe ou tira a peça da lista de desejos. */
export function WishButton({
  model,
  label = false,
}: {
  model: PublicCatalogModel;
  label?: boolean;
}) {
  const wished = useWishes().some((item) => item.id === model.id);
  const name = catalogModelDisplayName(model);
  return (
    <button
      type="button"
      className={label ? "hr-wish hr-wish-wide" : "hr-wish"}
      aria-pressed={wished}
      aria-label={
        label
          ? undefined
          : wished
            ? `Tirar ${name} dos desejos`
            : `Guardar ${name} nos desejos`
      }
      onClick={() => toggleWish(model)}
    >
      <Heart
        size={22}
        strokeWidth={2.5}
        fill={wished ? "currentColor" : "none"}
        aria-hidden="true"
      />
      {label && (
        <span>{wished ? "Nos seus desejos" : "Guardar nos desejos"}</span>
      )}
    </button>
  );
}
