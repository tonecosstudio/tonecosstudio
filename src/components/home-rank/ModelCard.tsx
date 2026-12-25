import { Link } from "react-router-dom";
import { Check, Plus } from "lucide-react";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import { useCatalogBrowsing } from "@/services/catalog/catalog-browsing-context";
import { cardCoverUrl } from "@/services/catalog/catalog-card-cover";
import type { PublicCatalogModel } from "@/services/catalog/public-catalog-gateway";
import {
  MAX_CANONICAL_SELECTION,
  toggleCanonicalSelection,
} from "@/services/catalog/public-catalog-selection";
import { WishButton } from "./WishButton";

/** Coloca ou tira a peça do pedido de orçamento. */
export function ChooseButton({
  model,
  className = "hr-choose",
}: {
  model: PublicCatalogModel;
  className?: string;
}) {
  const { selectedModels, setSelectedModels } = useCatalogBrowsing();
  const chosen = selectedModels.some((item) => item.id === model.id);
  const full = !chosen && selectedModels.length >= MAX_CANONICAL_SELECTION;
  const name = catalogModelDisplayName(model);
  return (
    <button
      type="button"
      className={className}
      aria-pressed={chosen}
      disabled={full}
      aria-label={chosen ? `Tirar ${name} do pedido` : `Escolher ${name}`}
      onClick={() =>
        setSelectedModels((current) => toggleCanonicalSelection(current, model))
      }
    >
      {chosen ? (
        <Check size={20} strokeWidth={3} aria-hidden="true" />
      ) : (
        <Plus size={20} strokeWidth={3} aria-hidden="true" />
      )}
      {full
        ? `Limite de ${MAX_CANONICAL_SELECTION} peças`
        : chosen
          ? "No pedido"
          : "Escolher"}
    </button>
  );
}

/** Peça do catálogo. Com várias versões, o card leva à lista delas. */
export function ModelCard({
  model,
  to,
  versions = 1,
  mediaUrl,
  priority = false,
}: {
  model: PublicCatalogModel;
  to: string;
  versions?: number;
  mediaUrl: ((key: string | null) => string | null) | undefined;
  priority?: boolean;
}) {
  return (
    <li className="hr-model">
      <Link to={to}>
        <div className="hr-model-image">
          <CanonicalCatalogImage
            src={mediaUrl ? cardCoverUrl(model, mediaUrl) : null}
            fallbackSrc={mediaUrl?.(model.coverStorageKey) ?? null}
            fetchPriority={priority ? "high" : undefined}
            alt={`Referência visual de ${model.name}`}
            loading={priority ? "eager" : "lazy"}
            imageClassName="h-full w-full object-cover"
          />
        </div>
        <strong>{catalogModelDisplayName(model)}</strong>
        <span>{model.franchise}</span>
      </Link>
      {versions > 1 ? (
        <Link className="hr-choose" to={to} tabIndex={-1} aria-hidden="true">
          Ver {versions} versões
        </Link>
      ) : (
        <>
          <WishButton model={model} />
          <ChooseButton model={model} />
        </>
      )}
    </li>
  );
}
