import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { PUBLIC_ROUTES, homeRankModelPath } from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { ModelCard } from "./ModelCard";

/** Mesmas exclusões editoriais da home atual (LandingPage). */
const EXCLUDED_MODEL_IDS = new Set([
  "mdl_20fd1bcacf1504630f1d",
  "mdl_93be42fe77b0641688f3",
  "mdl_f49a9e4caa5e19646979",
]);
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
    queryFn: ({ signal }) => gateway!.listRecent(24, signal),
    enabled: gateway !== null,
    retry: false,
    staleTime: 60_000,
  });
  const categoriesQuery = useQuery({
    queryKey: ["home-rank-categories"],
    queryFn: ({ signal }) => gateway!.listCategories(signal),
    enabled: gateway !== null,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const models = (recent.data ?? [])
    .filter((model) => !EXCLUDED_MODEL_IDS.has(model.id))
    .slice(0, CARDS);
  const categories = (categoriesQuery.data ?? [])
    .filter((category) => category.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, CATEGORIES);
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
          <ul className="hr-models hr-rail" tabIndex={0} aria-label="Modelos recentes" aria-busy={recent.isPending}>
            {recent.isPending
              ? Array.from({ length: CARDS }, (_, index) => (
                  <li key={index} className="hr-model hr-model-empty" />
                ))
              : models.map((model, index) => (
                  <ModelCard
                    key={model.id}
                    model={model}
                    to={homeRankModelPath(model.slug)}
                    imageUrl={gateway?.mediaUrl(model.coverStorageKey) ?? null}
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
                <li key={category.id} data-rank={TILE_COLORS[index % TILE_COLORS.length]}>
                  <Link
                    to={`${PUBLIC_ROUTES.homeRankCatalog}?category=${encodeURIComponent(category.id)}`}
                  >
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
