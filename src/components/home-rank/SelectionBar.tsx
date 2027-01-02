import { PUBLIC_ROUTES } from "@/config/routes";
import { Link } from "react-router-dom";
import { useCatalogBrowsing } from "@/services/catalog/catalog-browsing-context";
import { pieceLabel } from "./ranks";

/** Barra fixa que acompanha a escolha até o pedido de orçamento. */
export function SelectionBar() {
  const { selectedModels, setSelectedModels } = useCatalogBrowsing();
  const count = selectedModels.length;
  if (count === 0) return null;
  return (
    <div className="hr-tray" role="status">
      <div className="hr-wrap">
        <b>{pieceLabel(count)} no pedido</b>
        <button
          type="button"
          className="hr-link"
          onClick={() => setSelectedModels([])}
        >
          Limpar
        </button>
        <Link className="hr-button" to={PUBLIC_ROUTES.homeRankQuote}>
          Pedir orçamento
        </Link>
      </div>
    </div>
  );
}
