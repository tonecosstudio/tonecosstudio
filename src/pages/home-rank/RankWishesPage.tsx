import { useState } from "react";
import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import { ModelCard } from "@/components/home-rank/ModelCard";
import { PageTop } from "@/components/home-rank/PageTop";
import { openQuickSearch } from "@/components/home-rank/QuickSearch";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { SelectionBar } from "@/components/home-rank/SelectionBar";
import { pieceLabel } from "@/components/home-rank/ranks";
import { useWishes } from "@/components/home-rank/wishes";
import { homeRankModelPath, PUBLIC_ROUTES } from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCatalogBrowsing } from "@/services/catalog/catalog-browsing-context";
import { MAX_CANONICAL_SELECTION } from "@/services/catalog/public-catalog-selection";

/** Peças guardadas no aparelho, prontas para virar pedido ou ideia de presente. */
export default function RankWishesPage() {
  const wishes = useWishes();
  const gateway = useCatalogGateway();
  const { selectedModels, setSelectedModels } = useCatalogBrowsing();
  const [notice, setNotice] = useState("");
  const missing = wishes.filter(
    (wish) => !selectedModels.some((item) => item.id === wish.id),
  );

  const share = async () => {
    const text = [
      "Minha lista de desejos na TONART Studio:",
      ...wishes.map(
        (model) =>
          `${catalogModelDisplayName(model)} (${model.franchise}) ${window.location.origin}${homeRankModelPath(model.slug)}`,
      ),
    ].join("\n");
    try {
      if (typeof navigator.share === "function")
        await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setNotice("Lista copiada. É só colar na conversa.");
      }
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === "AbortError"))
        setNotice("Não deu para compartilhar agora.");
    }
  };

  return (
    <RankChrome
      rank="A"
      title="Lista de desejos"
      description="As peças do catálogo que você quer na sua estante."
    >
      <PageTop title="Lista de desejos" figure="A">
        <p>
          {wishes.length > 0
            ? `${pieceLabel(wishes.length)} esperando lugar na estante. A lista fica guardada neste aparelho.`
            : "Toque no coração de qualquer peça do catálogo e ela aparece aqui."}
        </p>
        {wishes.length > 0 ? (
          <div className="hr-actions">
            <button
              type="button"
              className="hr-button"
              disabled={missing.length === 0}
              onClick={() =>
                setSelectedModels((current) =>
                  [...current, ...missing].slice(0, MAX_CANONICAL_SELECTION),
                )
              }
            >
              {missing.length === 0 ? "Todas no pedido" : "Pôr todas no pedido"}
            </button>
            <button
              type="button"
              className="hr-link"
              onClick={() => void share()}
            >
              Mandar a lista para alguém
            </button>
          </div>
        ) : (
          <div className="hr-actions">
            <Link className="hr-button" to={PUBLIC_ROUTES.homeRankCatalog}>
              Abrir o catálogo
            </Link>
            <button type="button" className="hr-link" onClick={openQuickSearch}>
              Buscar um personagem
            </button>
          </div>
        )}
        {notice && <p role="status">{notice}</p>}
      </PageTop>
      <section className="hr-section" aria-label="Peças guardadas">
        <div className="hr-wrap">
          {wishes.length > 0 ? (
            <ul className="hr-models">
              {wishes.map((model) => (
                <ModelCard
                  key={model.id}
                  model={model}
                  to={homeRankModelPath(model.slug)}
                  mediaUrl={gateway?.mediaUrl}
                />
              ))}
            </ul>
          ) : (
            <ul className="hr-models hr-models-ghost" aria-hidden="true">
              {Array.from({ length: 4 }, (_, index) => (
                <li key={index}>
                  <Heart size={44} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <SelectionBar />
    </RankChrome>
  );
}
