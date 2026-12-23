import { useEffect, useState, type FormEvent } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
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
import {
  nextCatalogCursor,
  useCatalogGateway,
} from "@/hooks/useCatalogGateway";
import { useCatalogUniverses } from "@/hooks/useCatalogUniverses";
import { takeCatalogModelsPrefetch } from "@/services/catalog/prefetch-catalog-models";
import {
  validCatalogSlug,
  type PublicCatalogCharacterGroup,
} from "@/services/catalog/public-catalog-gateway";

/** O mesmo lote que o preload de `/modelos` pede. */
const PAGE_SIZE = 36;
const MIN_SEARCH = 3;
const MAX_FRANCHISES = 24;
const UNIVERSE_RANKS = ["A", "C", "B", "D", "E"] as const;
const number = new Intl.NumberFormat("pt-BR");
const slugParam = (value: string | null | undefined) =>
  value && validCatalogSlug(value) ? value : "";

type Gateway = NonNullable<ReturnType<typeof useCatalogGateway>>;
type Filters = NonNullable<Parameters<Gateway["listGroupedPage"]>[0]>;
type GroupsPage = {
  items: PublicCatalogCharacterGroup[];
  nextCursor: string | null;
  totals: { groups: number; models: number } | null;
};

const PLAIN = "plain:";

/**
 * Um card por personagem. O agrupamento depende de uma função recente do
 * banco; onde ela ainda não existe, a lista cai para um card por modelo. O
 * cursor das duas listas é diferente, por isso o da lista simples é marcado.
 */
async function loadGroups(
  gateway: Gateway,
  filters: Filters,
  signal: AbortSignal,
): Promise<GroupsPage> {
  if (!filters.cursor?.startsWith(PLAIN)) {
    try {
      const first =
        !filters.cursor &&
        !filters.search &&
        !filters.category &&
        !filters.franchise;
      const page = await ((first ? takeCatalogModelsPrefetch() : null) ??
        gateway.listGroupedPage(filters, signal));
      return {
        items: page.items,
        nextCursor: page.nextCursor,
        totals: { groups: page.totalGroups, models: page.totalModels },
      };
    } catch (error) {
      if (signal.aborted || filters.cursor) throw error;
    }
  }
  const page = await gateway.listPage(
    { ...filters, cursor: filters.cursor?.slice(PLAIN.length) },
    signal,
  );
  return {
    items: page.items.map((model) => ({
      normalizedName: model.id,
      franchiseSlug: model.franchiseSlug,
      modelCount: 1,
      imageCount: model.imageCount,
      representative: model,
    })),
    nextCursor: page.nextCursor && PLAIN + page.nextCursor,
    totals: null,
  };
}

export default function RankCatalogPage() {
  const [params] = useSearchParams();
  const path = useParams<{ category?: string; franchise?: string }>();
  const navigate = useNavigate();
  const search = (params.get("q") ?? "").trim().slice(0, 80);
  const category = slugParam(path.category ?? params.get("category"));
  const franchise = slugParam(path.franchise ?? params.get("franchise"));
  const [text, setText] = useState(search);
  const [hint, setHint] = useState("");
  useEffect(() => setText(search), [search]);

  const gateway = useCatalogGateway();
  const searchable = search.length === 0 || search.length >= MIN_SEARCH;
  const categories = useCatalogUniverses();
  const franchises = useQuery({
    queryKey: ["home-rank-franchises", category],
    queryFn: ({ signal }) =>
      gateway!.listFranchises({ category, limit: MAX_FRANCHISES }, signal),
    enabled: gateway !== null && category !== "",
    retry: false,
    staleTime: 15 * 60_000,
  });
  const groups = useInfiniteQuery({
    queryKey: ["home-rank-catalog", search, category, franchise],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      loadGroups(
        gateway!,
        {
          search: search || undefined,
          category: category || undefined,
          franchise: franchise || undefined,
          limit: PAGE_SIZE,
          cursor: pageParam || undefined,
        },
        signal,
      ),
    getNextPageParam: nextCatalogCursor,
    enabled: gateway !== null && searchable,
    retry: false,
    staleTime: 60_000,
  });

  const rows = groups.data?.pages.flatMap((page) => page.items) ?? [];
  const totals = groups.data?.pages[0]?.totals;
  const categoryLabel = categories.data?.find(
    (item) => item.id === category,
  )?.label;
  const franchiseLabel = franchise
    ? (franchises.data?.items.find((item) => item.id === franchise)?.label ??
      rows[0]?.representative.franchise)
    : undefined;

  const sorted = categories.data ?? [];
  const go = (next: { q?: string; category?: string; franchise?: string }) => {
    const values = { q: search, category, franchise, ...next };
    navigate(homeRankCatalogPath(values));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const query = text.trim();
    if (query.length > 0 && query.length < MIN_SEARCH) {
      setHint(`Escreva pelo menos ${MIN_SEARCH} letras.`);
      return;
    }
    setHint("");
    go({ q: query });
  };

  // Cada universo tem sua cor; sem filtro, o dourado da marca.
  const position = sorted.findIndex((item) => item.id === category);
  const rank =
    position < 0 ? "S" : UNIVERSE_RANKS[position % UNIVERSE_RANKS.length];
  const title = search
    ? `Resultados para “${search}”`
    : (franchiseLabel ?? categoryLabel ?? "Catálogo");

  return (
    <RankChrome
      rank={rank}
      title={title}
      url={homeRankCatalogPath({ category, franchise })}
      noindex={search !== ""}
      description="Busque entre milhares de modelos de anime, games e quadrinhos e peça o orçamento da sua estatueta."
    >
      <PageTop title={title} figure={rank} className="hr-catalog-top">
        <form className="hr-search" role="search" onSubmit={submit}>
          <label htmlFor="hr-catalog-q">Personagem ou série</label>
          <div>
            <input
              id="hr-catalog-q"
              type="search"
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

      <section className="hr-section hr-catalog" aria-label="Modelos">
        <div className="hr-wrap">
          <nav className="hr-tabs" aria-label="Universos">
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
          {category && (franchises.data?.items.length ?? 0) > 1 && (
            <label className="hr-franchise">
              Série ou jogo
              <select
                value={franchise}
                onChange={(event) => go({ franchise: event.target.value })}
              >
                <option value="">Todos</option>
                {franchise &&
                  !franchises.data?.items.some(
                    (item) => item.id === franchise,
                  ) && (
                    <option value={franchise}>
                      {franchiseLabel ?? franchise}
                    </option>
                  )}
                {franchises.data?.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label} ({number.format(item.count)})
                  </option>
                ))}
              </select>
            </label>
          )}

          <p className="hr-count" role="status">
            {!searchable
              ? `Escreva pelo menos ${MIN_SEARCH} letras para buscar.`
              : gateway === null || groups.isError
                ? ""
                : groups.isPending
                  ? "Buscando modelos…"
                  : totals && totals.models > 0
                    ? `${number.format(totals.models)} ${totals.models === 1 ? "modelo" : "modelos"} de ${number.format(totals.groups)} ${totals.groups === 1 ? "personagem" : "personagens"}`
                    : ""}
          </p>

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
                    key={`${group.franchiseSlug}/${group.normalizedName}`}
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
