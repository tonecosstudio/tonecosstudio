import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { openQuickSearch } from "@/components/home-rank/QuickSearch";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { PUBLIC_ROUTES } from "@/config/routes";

/** Endereço que não existe dentro da nova identidade. */
export default function RankNotFoundPage() {
  return (
    <RankChrome
      rank="E"
      title="Página não encontrada"
      description="Este endereço não existe na TONART Studio."
      noindex
    >
      <section className="hr-page-top hr-lost">
        <div className="hr-wrap">
          <div>
            <h1>Este card ainda não foi revelado</h1>
            <p>
              O endereço mudou ou foi digitado errado. A peça que você procura
              pode estar no catálogo.
            </p>
            <div className="hr-actions">
              <button
                type="button"
                className="hr-button"
                onClick={openQuickSearch}
              >
                <Search size={20} aria-hidden="true" />
                Buscar um personagem
              </button>
              <Link className="hr-link" to={PUBLIC_ROUTES.homeRank}>
                Voltar para a home
              </Link>
            </div>
          </div>
          <div className="hr-lost-card" aria-hidden="true">
            ?
          </div>
        </div>
      </section>
    </RankChrome>
  );
}
