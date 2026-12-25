import { Link, useParams } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import { CoverFan } from "@/components/home-rank/CoverFan";
import { ModelCard } from "@/components/home-rank/ModelCard";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { SelectionBar } from "@/components/home-rank/SelectionBar";
import { BRAND_NAME } from "@/config/brand";
import {
  homeRankCharacterPath,
  homeRankModelPath,
  PUBLIC_ROUTES,
} from "@/config/routes";
import {
  nextCatalogCursor,
  useCatalogGateway,
} from "@/hooks/useCatalogGateway";

/** Todas as versões de um personagem, a partir do modelo que o representa. */
export default function RankCharacterPage() {
  const { slug = "" } = useParams<{ slug: string }>();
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
    queryKey: ["home-rank-versions", base?.name, base?.franchiseSlug],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      gateway!.listCharacterModels(
        {
          name: base!.name,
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
  const total = versions.data?.pages[0]?.totalModels;
  const failed =
    gateway === null || character.isError || (versions.isError && !rows.length);
  const name = base
    ? catalogModelDisplayName(base)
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
                {base.franchise}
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
