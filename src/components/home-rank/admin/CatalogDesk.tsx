import { useDeferredValue, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Eye, EyeOff, Layers, Pencil, Star } from "lucide-react";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import { homeRankModelPath } from "@/config/routes";
import {
  nextCatalogCursor,
  useCatalogGateway,
} from "@/hooks/useCatalogGateway";
import { useCatalogUniverses } from "@/hooks/useCatalogUniverses";
import { useDeskAction } from "@/hooks/useDesk";
import {
  loadCatalogPage,
  MAX_FEATURED,
  renameModel,
  saveFeatured,
  setModelVisible,
  type CatalogKind,
  type CatalogRow,
} from "@/services/admin/desk/catalog-desk-service";
import { monthShort } from "@/services/collections/collection-calendar";
import { useDeskCollections } from "@/hooks/useDeskCollections";
import { deskErrorText } from "@/hooks/desk-error-text";
import { Picture } from "../account/parts";
import { AddToCollection } from "./AddToCollection";
import { ShelfDesk } from "./ShelfDesk";
import { count, Empty, Fail } from "./parts";

const KINDS: Array<[CatalogKind, string]> = [
  ["all", "No site"],
  ["featured", "Destaques"],
  ["hidden", "Ocultos"],
  ["no_cover", "Sem capa"],
  ["renamed", "Renomeados"],
];
const EMPTY: Record<CatalogKind, string> = {
  all: "Nenhum modelo com esse nome.",
  featured:
    "Nenhum destaque. Toque na estrela de um modelo para ele abrir a vitrine da home.",
  hidden: "Nenhum modelo oculto.",
  no_cover: "Todos os modelos têm capa.",
  renamed: "Nenhum nome corrigido.",
};

function Row({
  row,
  place,
  image,
  hidden,
  starred,
  picked,
  locked,
  onPick,
  onStar,
  onChange,
}: {
  row: CatalogRow;
  /** Coleção e mês em que o modelo já está. */
  place: string | undefined;
  image: string | null;
  hidden: boolean;
  starred: boolean;
  picked: boolean;
  locked: boolean;
  onPick: () => void;
  onStar: () => void;
  onChange: () => Promise<unknown>;
}) {
  const [name, setName] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { busy, error, run } = useDeskAction();
  const shown = catalogModelDisplayName(row);
  const rename = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await renameModel(row.slug, name ?? "");
      setName(null);
      await onChange();
    });
  };
  return (
    <li data-picked={picked}>
      <label className="ad-pickbox">
        <input
          type="checkbox"
          checked={picked}
          disabled={locked}
          onChange={onPick}
        />
        <span className="sr-only">Selecionar {shown}</span>
      </label>
      <Picture src={image} name={shown} />
      {name === null ? (
        <div className="ad-model">
          {hidden ? (
            <strong>{shown}</strong>
          ) : (
            <Link to={homeRankModelPath(row.slug)}>{shown}</Link>
          )}
          <span>
            {row.franchise}, {row.code},{" "}
            {row.imageCount === 0
              ? "sem fotos"
              : count(row.imageCount, "foto", "fotos")}
          </span>
          {place && <em>{place}</em>}
          {hidden && row.hiddenReason && <em>{row.hiddenReason}</em>}
        </div>
      ) : (
        <form className="ad-rename" onSubmit={rename}>
          <input
            autoFocus
            maxLength={160}
            aria-label="Nome no site"
            placeholder="Vazio volta ao nome original"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="hr-button" disabled={busy}>
            Salvar
          </button>
          <button
            type="button"
            className="hr-link"
            onClick={() => setName(null)}
          >
            Voltar
          </button>
        </form>
      )}
      <div className="ad-row-tools">
        {!hidden && (
          <>
            <button
              type="button"
              aria-expanded={adding}
              onClick={() => setAdding(!adding)}
            >
              <Layers size={20} aria-hidden="true" />
              Coleção
            </button>
            <button
              type="button"
              aria-pressed={starred}
              disabled={locked}
              onClick={onStar}
            >
              <Star
                size={20}
                fill={starred ? "currentColor" : "none"}
                aria-hidden="true"
              />
              {starred ? "Destacado" : "Destacar"}
            </button>
            <button
              type="button"
              disabled={locked}
              onClick={() => setName(row.name)}
            >
              <Pencil size={20} aria-hidden="true" />
              Renomear
            </button>
          </>
        )}
        <button
          type="button"
          disabled={locked || busy}
          onClick={() =>
            void run(async () => {
              await setModelVisible(row, hidden);
              await onChange();
            })
          }
        >
          {hidden ? (
            <Eye size={20} aria-hidden="true" />
          ) : (
            <EyeOff size={20} aria-hidden="true" />
          )}
          {hidden ? "Mostrar" : "Ocultar"}
        </button>
      </div>
      <Fail text={error} />
      {adding && <AddToCollection models={[{ ...row, name: shown }]} />}
    </li>
  );
}

/** Milhares de modelos: busca, recortes e mudanças em lote. */
export function CatalogDesk() {
  const gateway = useCatalogGateway();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<CatalogKind>("all");
  const [shelves, setShelves] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [franchise, setFranchise] = useState("");
  const [picked, setPicked] = useState<Map<string, CatalogRow>>(new Map());
  const [progress, setProgress] = useState("");
  const [grouping, setGrouping] = useState(false);
  const places = new Map(
    useDeskCollections().list.flatMap((collection) =>
      collection.items.flatMap((item) =>
        item.modelSlug
          ? [
              [
                item.modelSlug,
                `${collection.name}${item.month ? `, ${monthShort(item.month)}` : ""}`,
              ] as const,
            ]
          : [],
      ),
    ),
  );
  const action = useDeskAction();
  const query = useDeferredValue(search.trim());
  // A busca pública pede três letras; os recortes do admin não.
  const searchable = kind !== "all" || query === "" || query.length >= 3;

  const categories = useCatalogUniverses();
  const franchises = useQuery({
    queryKey: ["desk-franchises", category],
    queryFn: ({ signal }) =>
      gateway!.listFranchises({ category, limit: 1500 }, signal),
    enabled: gateway !== null && category !== "",
    retry: false,
  });
  // Também diz se o banco já tem as funções do painel.
  const featured = useQuery({
    queryKey: ["desk-catalog", "featured"],
    queryFn: () =>
      loadCatalogPage(gateway!, {
        kind: "featured",
        search: "",
        category: "",
        franchise: "",
        cursor: "",
      }),
    enabled: gateway !== null,
    retry: false,
  });
  const locked = featured.isError;
  const list = useInfiniteQuery({
    queryKey: ["desk-catalog", kind, query, category, franchise],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      loadCatalogPage(
        gateway!,
        { kind, search: query, category, franchise, cursor: pageParam },
        signal,
      ),
    getNextPageParam: (last, pages, param, params) =>
      nextCatalogCursor({ nextCursor: last.next }, pages, param, params),
    enabled: gateway !== null && searchable && (kind === "all" || !locked),
    retry: false,
  });
  const rows = list.data?.pages.flatMap((page) => page.rows) ?? [];
  const total =
    kind === "all"
      ? query || category
        ? null
        : categories.data?.reduce((sum, item) => sum + (item.count ?? 0), 0)
      : list.data?.pages[0]?.total;
  const stars = featured.data?.rows ?? [];
  const refresh = () =>
    Promise.all(
      [
        "desk-catalog",
        "home-rank-catalog",
        "tonecos-landing-recent-models",
        "home-rank-categories",
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    );

  const change = (next: CatalogKind) => {
    setKind(next);
    setPicked(new Map());
  };
  const pick = (row: CatalogRow) =>
    setPicked((current) => {
      const next = new Map(current);
      if (!next.delete(row.slug)) next.set(row.slug, row);
      return next;
    });
  const star = (row: CatalogRow) =>
    void action.run(async () => {
      const on = stars.some((item) => item.slug === row.slug);
      await saveFeatured(
        on ? stars.filter((item) => item.slug !== row.slug) : [...stars, row],
      );
      await refresh();
    });
  const bulk = (visible: boolean) =>
    void action.run(async () => {
      const queue = [...picked.values()];
      let done = 0;
      try {
        for (const row of queue) {
          setProgress(`${done + 1} de ${queue.length}`);
          await setModelVisible(row, visible);
          done += 1;
          // O que já foi sai da seleção: se algo falhar, sobra só o que falta.
          setPicked((current) => {
            const next = new Map(current);
            next.delete(row.slug);
            return next;
          });
        }
      } finally {
        setProgress("");
        if (done > 0) await refresh();
      }
    });

  const chips = (
    <div className="hr-chips" role="group" aria-label="Recorte do catálogo">
      {KINDS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={!shelves && kind === key}
          disabled={locked && key !== "all"}
          onClick={() => {
            setShelves(false);
            change(key);
          }}
        >
          {label}
          {key === "featured" && stars.length > 0 ? ` ${stars.length}` : ""}
        </button>
      ))}
      <button
        type="button"
        aria-pressed={shelves}
        onClick={() => setShelves(true)}
      >
        Estúdios e categorias
      </button>
    </div>
  );
  if (shelves)
    return (
      <div className="ad-board">
        {chips}
        <ShelfDesk />
      </div>
    );
  return (
    <div className="ad-board">
      {chips}
      <div className="ad-tools">
        <label className="ad-search">
          <span className="sr-only">Buscar modelo</span>
          <input
            type="search"
            placeholder="Personagem, série ou código"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        {kind === "all" && (
          <>
            <select
              aria-label="Universo"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setFranchise("");
              }}
            >
              <option value="">Todos os universos</option>
              {categories.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            {category && (
              <select
                aria-label="Série"
                value={franchise}
                onChange={(event) => setFranchise(event.target.value)}
              >
                <option value="">Todas as séries</option>
                {franchises.data?.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
        <p role="status">
          {!searchable
            ? "Digite pelo menos três letras."
            : list.isFetching
              ? "Buscando…"
              : typeof total === "number"
                ? count(total, "modelo", "modelos")
                : rows.length > 0
                  ? `${rows.length}${list.hasNextPage ? "+" : ""} encontrados`
                  : ""}
        </p>
      </div>
      {locked && (
        <p className="ad-locked">
          {deskErrorText(featured.error)} Por enquanto dá para buscar e conferir
          os modelos.
        </p>
      )}
      <Fail text={action.error} />
      {gateway === null || list.isError ? (
        <p className="ac-fail" role="alert">
          O catálogo não carregou agora.{" "}
          {gateway && (
            <button
              type="button"
              className="hr-link"
              onClick={() => void list.refetch()}
            >
              Tentar de novo
            </button>
          )}
        </p>
      ) : list.isPending && searchable ? (
        <div className="ac-skeleton" />
      ) : (
        <>
          {rows.length === 0 && searchable && <Empty>{EMPTY[kind]}</Empty>}
          <ul className="ad-models">
            {rows.map((row) => (
              <Row
                key={`${row.slug}-${row.name}`}
                row={row}
                place={places.get(row.slug)}
                image={gateway?.mediaUrl(row.coverStorageKey) ?? null}
                hidden={kind === "hidden"}
                starred={stars.some((item) => item.slug === row.slug)}
                picked={picked.has(row.slug)}
                locked={locked || action.busy}
                onPick={() => pick(row)}
                onStar={() => star(row)}
                onChange={refresh}
              />
            ))}
          </ul>
          {list.hasNextPage && (
            <button
              type="button"
              className="hr-button ad-start"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? "Carregando…" : "Carregar mais"}
            </button>
          )}
        </>
      )}
      {picked.size > 0 && (
        <div
          className="ad-bulk"
          role="region"
          aria-label="Modelos selecionados"
        >
          <b>{progress || count(picked.size, "selecionado", "selecionados")}</b>
          <button
            type="button"
            className="hr-button"
            disabled={action.busy}
            onClick={() => bulk(kind === "hidden")}
          >
            {kind === "hidden" ? "Mostrar no site" : "Ocultar do site"}
          </button>
          {kind !== "hidden" && (
            <button
              type="button"
              className="hr-button"
              aria-expanded={grouping}
              disabled={action.busy}
              onClick={() => setGrouping(!grouping)}
            >
              Pôr em uma coleção
            </button>
          )}
          <button
            type="button"
            className="hr-link"
            disabled={action.busy}
            onClick={() => {
              setPicked(new Map());
              setGrouping(false);
            }}
          >
            Limpar
          </button>
          {grouping && (
            <AddToCollection
              key={[...picked.keys()].join()}
              models={[...picked.values()].map((row) => ({
                ...row,
                name: catalogModelDisplayName(row),
              }))}
            />
          )}
        </div>
      )}
      {kind === "featured" && stars.length > 0 && (
        <p className="hr-note">
          Até {MAX_FEATURED} destaques, na ordem em que você marcou. Eles
          aparecem antes dos recém-chegados na home.
        </p>
      )}
    </div>
  );
}
