import { useEffect, useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  SeriesPicker,
  SeriesRail,
  TypeFilter,
  useChosenInView,
  useSeries,
} from "@/components/home-rank/CatalogFilters";
import { ModelCard } from "@/components/home-rank/ModelCard";
import { PageTop } from "@/components/home-rank/PageTop";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { SelectionBar } from "@/components/home-rank/SelectionBar";
import {
  homeRankCatalogPath,
  homeRankCharacterPath,
  homeRankModelPath,
  PUBLIC_ROUTES,
} from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCatalogUniverses } from "@/hooks/useCatalogUniverses";
import { takeCatalogModelsPrefetch } from "@/services/catalog/prefetch-catalog-models";
import {
  MIN_BROWSE_SEARCH,
  isPieceType,
  PIECE_TYPES,
  validCatalogSlug,
  type CatalogSort,
  type PieceType,
} from "@/services/catalog/public-catalog-gateway";

/** O mesmo lote que o preload de `/modelos` pede. */
const PAGE_SIZE = 36;
const UNIVERSE_RANKS = ["A", "C", "B", "D", "E"] as const;
const number = new Intl.NumberFormat("pt-BR");
const slugParam = (value: string | null | undefined) =>
  value && validCatalogSlug(value) ? value : "";
/** Categorias que viraram formato: o endereço antigo leva ao recorte certo. */
const MOVED_CATEGORIES: Record<string, PieceType> = { chibis: "chibi" };

type Next = {
  q?: string;
  category?: string;
  franchise?: string;
  tipo?: string;
  ordem?: string;
};

export default function RankCatalogPage() {
  const [params] = useSearchParams();
  const path = useParams<{ category?: string; franchise?: string }>();
  const navigate = useNavigate();
  const search = (params.get("q") ?? "").trim().slice(0, 80);
  const category = slugParam(path.category ?? params.get("category"));
  const franchise = slugParam(path.franchise ?? params.get("franchise"));
  const typeParam = params.get("tipo") ?? "";
  const type = isPieceType(typeParam) ? typeParam : "";
  const sort: CatalogSort = params.get("ordem") === "az" ? "az" : "popular";
  const [text, setText] = useState(search);
  const [hint, setHint] = useState("");
  useEffect(() => setText(search), [search]);

  const gateway = useCatalogGateway();
  const searchable = search.length === 0 || search.length >= MIN_BROWSE_SEARCH;
  const categories = useCatalogUniverses();
  const series = useSeries(category);
  const tabs = useChosenInView<HTMLElement>(
    `${category}/${categories.data?.length ?? 0}`,
  );
  const plain =
    !search && !category && !franchise && !type && sort === "popular";
  const groups = useInfiniteQuery({
    queryKey: ["home-rank-catalog", search, category, franchise, type, sort],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      (plain && pageParam === 0 ? takeCatalogModelsPrefetch() : null) ??
      gateway!.browse(
        {
          search: search || undefined,
          category: category || undefined,
          franchise: franchise || undefined,
          type: type || undefined,
          sort,
          limit: PAGE_SIZE,
          offset: pageParam,
        },
        signal,
      ),
    getNextPageParam: (page) => page.nextOffset,
    enabled: gateway !== null && searchable,
    // O banco grátis pode demorar na primeira leitura; a segunda costuma vir.
    retry: 1,
    staleTime: 60_000,
  });

  const moved = MOVED_CATEGORIES[category];
  if (moved) {
    return <Navigate replace to={homeRankCatalogPath({ tipo: moved })} />;
  }

  // O preload e a página podem trazer a mesma peça na virada; fica a primeira.
  const seen = new Set<string>();
  const rows = (groups.data?.pages.flatMap((page) => page.items) ?? []).filter(
    ({ representative: { id } }) => !seen.has(id) && seen.add(id),
  );
  const first = groups.data?.pages[0];
  const sorted = categories.data ?? [];
  const categoryLabel = sorted.find((item) => item.id === category)?.label;
  const franchiseLabel = franchise
    ? (series.data?.find((item) => item.id === franchise)?.label ??
      rows[0]?.representative.franchise)
    : undefined;

  const go = (next: Next) => {
    // Com os filtros presos no topo, a lista nova começa do começo dela.
    const list = document.getElementById("hr-catalog-list");
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView();
    navigate(
      homeRankCatalogPath({
        q: search,
        category,
        franchise,
        tipo: type,
        ordem: sort === "az" ? "az" : "",
        ...next,
      }),
    );
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const query = text.trim();
    if (query.length > 0 && query.length < MIN_BROWSE_SEARCH) {
      setHint(`Escreva pelo menos ${MIN_BROWSE_SEARCH} letras.`);
      return;
    }
    setHint("");
    go({ q: query });
  };

  // Cada universo tem sua cor; sem filtro, o dourado da marca.
  const position = sorted.findIndex((item) => item.id === category);
  const rank =
    position < 0 ? "S" : UNIVERSE_RANKS[position % UNIVERSE_RANKS.length];
  const place = franchiseLabel ?? categoryLabel;
  const title = search
    ? `Resultados para “${search}”`
    : place
      ? type
        ? `${PIECE_TYPES[type]} de ${place}`
        : place
      : type
        ? PIECE_TYPES[type]
        : "Catálogo";
  const filtered = Boolean(search || category || franchise || type);

  return (
    <RankChrome
      rank={rank}
      title={title}
      url={homeRankCatalogPath({ category, franchise })}
      noindex={search !== "" || type !== "" || sort === "az"}
      description={
        place
          ? `Estatuetas de ${place} impressas sob encomenda e pintadas à mão. Escolha o personagem e peça o orçamento.`
          : "Busque entre milhares de modelos de anime, games e quadrinhos e peça o orçamento da sua estatueta."
      }
    >
      <PageTop title={title} figure={rank} className="hr-catalog-top">
        <form className="hr-search" role="search" onSubmit={submit}>
          <label htmlFor="hr-catalog-q">Personagem ou série</label>
          <div>
            <input
              id="hr-catalog-q"
              type="search"
              placeholder="Personagem ou série"
              maxLength={80}
              value={text}
              aria-describedby={hint ? "hr-catalog-hint" : undefined}
              onChange={(event) => setText(event.target.value)}
            />
            <button type="submit">Buscar</button>
          </div>
          {hint && (
            <p id="hr-catalog-hint" role="alert">
              {hint}
            </p>
          )}
        </form>
      </PageTop>

      <section
        id="hr-catalog-list"
        className="hr-section hr-catalog"
        aria-label="Modelos"
      >
        <div className="hr-wrap">
          <nav ref={tabs} className="hr-tabs" aria-label="Universos">
            <button
              type="button"
              aria-pressed={!category}
              onClick={() => go({ category: "", franchise: "" })}
            >
              Tudo
            </button>
            {sorted.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.id === category}
                onClick={() => go({ category: item.id, franchise: "" })}
              >
                {item.label} <span>{number.format(item.count)}</span>
              </button>
            ))}
          </nav>
          {!franchise && !search && !type && series.data && (
            <SeriesRail series={series.data} />
          )}

          <div className="hr-catalog-bar">
            <div className="hr-filters">
              {series.data && series.data.length > 1 && (
                <SeriesPicker
                  series={series.data}
                  value={franchise}
                  label={franchiseLabel}
                  onChange={(item) =>
                    go(
                      item
                        ? { category: item.category, franchise: item.id }
                        : { franchise: "" },
                    )
                  }
                />
              )}
              <label className="hr-sort">
                <span>Ordem</span>
                <select
                  value={sort}
                  onChange={(event) =>
                    go({ ordem: event.target.value === "az" ? "az" : "" })
                  }
                >
                  <option value="popular">Mais versões</option>
                  <option value="az">A a Z</option>
                </select>
              </label>
            </div>
            <TypeFilter
              types={first?.types ?? {}}
              value={type}
              onChange={(tipo) => go({ tipo })}
            />
          </div>

          <div className="hr-count">
            <p role="status">
              {!searchable
                ? `Escreva pelo menos ${MIN_BROWSE_SEARCH} letras para buscar.`
                : gateway === null || groups.isError
                  ? ""
                  : groups.isPending
                    ? "Buscando peças…"
                    : first && first.totalModels > 0
                      ? `${number.format(first.totalModels)} ${first.totalModels === 1 ? "peça" : "peças"} de ${number.format(first.totalGroups)} ${first.totalGroups === 1 ? "personagem" : "personagens"}`
                      : ""}
            </p>
            {filtered && (
              <Link className="hr-link" to={PUBLIC_ROUTES.homeRankCatalog}>
                Limpar filtros
              </Link>
            )}
          </div>

          {gateway === null || (groups.isError && rows.length === 0) ? (
            <div className="hr-empty" role="alert">
              <p>O catálogo não carregou agora.</p>
              {gateway && (
                <button
                  type="button"
                  className="hr-button"
                  onClick={() => void groups.refetch()}
                >
                  Tentar de novo
                </button>
              )}
            </div>
          ) : groups.isSuccess && rows.length === 0 ? (
            <div className="hr-empty">
              <p>
                Não achamos nada com esses filtros. Tente outro nome ou peça a
                peça que você imaginou.
              </p>
              <div className="hr-actions">
                <button
                  type="button"
                  className="hr-button"
                  onClick={() => navigate(PUBLIC_ROUTES.homeRankCatalog)}
                >
                  Ver todo o catálogo
                </button>
                <Link className="hr-link" to={PUBLIC_ROUTES.homeRankQuote}>
                  Pedir por mensagem
                </Link>
              </div>
            </div>
          ) : (
            <ul className="hr-models" aria-busy={groups.isFetching}>
              {rows.map((group, index) => {
                const model = group.representative;
                return (
                  <ModelCard
                    key={model.id}
                    model={model}
                    versions={group.modelCount}
                    to={
                      group.modelCount > 1
                        ? homeRankCharacterPath(model.slug)
                        : homeRankModelPath(model.slug)
                    }
                    mediaUrl={gateway.mediaUrl}
                    priority={index < 4}
                  />
                );
              })}
              {groups.isPending &&
                searchable &&
                Array.from({ length: 8 }, (_, index) => (
                  <li key={index} className="hr-model hr-model-empty" />
                ))}
            </ul>
          )}

          {groups.hasNextPage && (
            <div className="hr-more">
              {groups.isFetchNextPageError && (
                <p className="hr-error" role="alert">
                  Não carregou. Tente de novo.
                </p>
              )}
              <button
                type="button"
                className="hr-button"
                disabled={groups.isFetchingNextPage}
                onClick={() => void groups.fetchNextPage()}
              >
                {groups.isFetchingNextPage ? "Carregando…" : "Mostrar mais"}
              </button>
            </div>
          )}
        </div>
      </section>
      <SelectionBar />
    </RankChrome>
  );
}
