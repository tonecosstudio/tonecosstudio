import { Link, useParams, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { catalogCharacterName } from "@/components/catalog/CatalogTaxonomy";
import { TypeFilter } from "@/components/home-rank/CatalogFilters";
import { CoverFan } from "@/components/home-rank/CoverFan";
import { ModelCard } from "@/components/home-rank/ModelCard";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { SelectionBar } from "@/components/home-rank/SelectionBar";
import { BRAND_NAME } from "@/config/brand";
import {
  homeRankCatalogPath,
  homeRankCharacterPath,
  homeRankModelPath,
  PUBLIC_ROUTES,
} from "@/config/routes";
import {
  nextCatalogCursor,
  useCatalogGateway,
} from "@/hooks/useCatalogGateway";
import { isPieceType } from "@/services/catalog/public-catalog-gateway";

/** Todas as versões de um personagem, a partir do modelo que o representa. */
export default function RankCharacterPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [params, setParams] = useSearchParams();
  const typeParam = params.get("tipo") ?? "";
  const type = isPieceType(typeParam) ? typeParam : "";
  const gateway = useCatalogGateway();
  const character = useQuery({
    queryKey: ["home-rank-model", slug],
    queryFn: ({ signal }) => gateway!.getModel(slug, signal),
    enabled: gateway !== null,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const base = character.data;
  const versions = useInfiniteQuery({
    queryKey: [
      "home-rank-versions",
      base?.characterName,
      base?.franchiseSlug,
      type,
    ],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      gateway!.listCharacterModels(
        {
          name: catalogCharacterName(base!),
          type: type || undefined,
          franchiseSlug: base!.franchiseSlug,
          limit: 24,
          cursor: pageParam || undefined,
        },
        signal,
      ),
    getNextPageParam: nextCatalogCursor,
    enabled: base !== undefined,
    retry: false,
    staleTime: 60_000,
  });
  const rows = versions.data?.pages.flatMap((page) => page.items) ?? [];
  const first = versions.data?.pages[0];
  // O total do personagem não muda com o filtro de formato.
  const total = first
    ? Object.values(first.types).reduce((sum, count) => sum + count, 0) ||
      first.totalModels
    : undefined;
  const failed =
    gateway === null || character.isError || (versions.isError && !rows.length);
  const name = base
    ? catalogCharacterName(base)
    : failed
      ? "Personagem"
      : "Carregando…";

  // Mesma frase que `api/personagem-shell.js` serve ao Google.
  const description =
    base && total !== undefined
      ? `Modelos de ${name} (${base.franchise}): ${total} ${total === 1 ? "modelo" : "modelos"} do acervo TONART Studio — cada modelo é uma referência distinta, com a sua própria galeria.`
      : "Modelos de um personagem do acervo TONART Studio: cada modelo é uma referência distinta, com a sua própria galeria.";
  const cover = (base && gateway?.mediaUrl(base.coverStorageKey)) ?? undefined;

  return (
    <RankChrome
      rank="S"
      title={base ? `Modelos de ${name} — ${BRAND_NAME}` : name}
      description={description}
      image={cover}
      url={base ? homeRankCharacterPath(base.slug) : undefined}
    >
      <section className="hr-page-top">
        <div className="hr-wrap">
          <div>
            <Link
              className="hr-link hr-back"
              to={PUBLIC_ROUTES.homeRankCatalog}
            >
              Voltar ao catálogo
            </Link>
            <h1>{name}</h1>
            {base && (
              <p>
                <Link
                  className="hr-link"
                  to={homeRankCatalogPath({
                    category: base.categorySlug,
                    franchise: base.franchiseSlug,
                  })}
                >
                  {base.franchise}
                </Link>
                {total
                  ? `, ${total} ${total === 1 ? "versão" : "versões"}`
                  : ""}
              </p>
            )}
          </div>
          {rows.length > 1 && <CoverFan items={rows} />}
        </div>
      </section>
      <section className="hr-section" aria-label="Versões">
        <div className="hr-wrap">
          <TypeFilter
            types={first?.types ?? {}}
            value={type}
            onChange={(next) =>
              setParams(next ? { tipo: next } : {}, { replace: true })
            }
          />
          {failed ? (
            <div className="hr-empty" role="alert">
              <p>Não conseguimos abrir este personagem agora.</p>
              {gateway && (
                <button
                  type="button"
                  className="hr-button"
                  onClick={() =>
                    void (character.isError
                      ? character.refetch()
                      : versions.refetch())
                  }
                >
                  Tentar de novo
                </button>
              )}
            </div>
          ) : (
            <ul className="hr-models" aria-busy={versions.isFetching}>
              {rows.map((model, index) => (
                <ModelCard
                  key={model.id}
                  model={model}
                  to={homeRankModelPath(model.slug)}
                  mediaUrl={gateway.mediaUrl}
                  priority={index < 4}
                />
              ))}
            </ul>
          )}
          {versions.hasNextPage && (
            <div className="hr-more">
              <button
                type="button"
                className="hr-button"
                disabled={versions.isFetchingNextPage}
                onClick={() => void versions.fetchNextPage()}
              >
                {versions.isFetchingNextPage ? "Carregando…" : "Mostrar mais"}
              </button>
            </div>
          )}
        </div>
      </section>
      <SelectionBar />
    </RankChrome>
  );
}
