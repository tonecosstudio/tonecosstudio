import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  PUBLIC_ROUTES,
  homeRankCatalogPath,
  homeRankModelPath,
} from "@/config/routes";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCatalogUniverses } from "@/hooks/useCatalogUniverses";
import {
  HOME_EXCLUDED_MODEL_IDS,
  takeLandingRecentPrefetch,
} from "@/services/catalog/prefetch-landing-recent";
import { ModelCard } from "./ModelCard";

const CARDS = 10;
const CATEGORIES = 9;
/** Cores dos ladrilhos, sem repetir entre vizinhos. */
const TILE_COLORS = ["A", "C", "B", "S", "D", "E", "C", "A", "D"] as const;
const count = new Intl.NumberFormat("pt-BR");

/** Modelos recentes e índice de categorias, os dois lidos do catálogo real. */
export function CatalogSection() {
  const gateway = useCatalogGateway();
  const recent = useQuery({
    queryKey: ["tonecos-landing-recent-models", 24],
    queryFn: ({ signal }) =>
      takeLandingRecentPrefetch() ?? gateway!.listRecent(24, signal),
    enabled: gateway !== null,
    // O banco grátis pode demorar na primeira leitura; a segunda costuma vir.
    retry: 2,
    staleTime: 60_000,
  });
  const categoriesQuery = useCatalogUniverses();
  const models = (recent.data ?? [])
    .filter((model) => !HOME_EXCLUDED_MODEL_IDS.has(model.id))
    .slice(0, CARDS);
  const categories = (categoriesQuery.data ?? []).slice(0, CATEGORIES);
  const failed = gateway === null || recent.isError;

  return (
    <section id="catalogo" className="hr-section" aria-labelledby="hr-catalog">
      <div className="hr-wrap">
        <div className="hr-head">
          <h2 id="hr-catalog">Chegaram ao catálogo</h2>
          <Link className="hr-link" to={PUBLIC_ROUTES.homeRankCatalog}>
            Ver todos os modelos
          </Link>
        </div>

        {failed ? (
          <p className="hr-note" role="alert">
            Os modelos recentes não carregaram.{" "}
            {gateway && (
              <button
                type="button"
                className="hr-link"
                onClick={() => void recent.refetch()}
              >
                Tentar de novo
              </button>
            )}
          </p>
        ) : (
          <ul
            className="hr-models hr-rail"
            tabIndex={0}
            aria-label="Modelos recentes"
            aria-busy={recent.isPending}
          >
            {recent.isPending
              ? Array.from({ length: CARDS }, (_, index) => (
                  <li key={index} className="hr-model hr-model-empty" />
                ))
              : models.map((model, index) => (
                  <ModelCard
                    key={model.id}
                    model={model}
                    to={homeRankModelPath(model.slug)}
                    mediaUrl={gateway?.mediaUrl}
                    priority={index < 4}
                  />
                ))}
          </ul>
        )}

        {categories.length > 0 && (
          <nav className="hr-index" aria-label="Categorias do catálogo">
            <h3>Escolha por universo</h3>
            <ul>
              {categories.map((category, index) => (
                <li
                  key={category.id}
                  data-rank={TILE_COLORS[index % TILE_COLORS.length]}
                >
                  <Link to={homeRankCatalogPath({ category: category.id })}>
                    <i>
                      <CanonicalCatalogImage
                        src={
                          gateway?.mediaUrl(category.coverStorageKey ?? null) ??
                          null
                        }
                        alt=""
                        imageClassName="h-full w-full object-cover"
                        fallbackIcon={<></>}
                        fallbackLabel=""
                      />
                    </i>
                    <span>{category.label}</span>
                    <b>{count.format(category.count)}</b>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </section>
  );
}
