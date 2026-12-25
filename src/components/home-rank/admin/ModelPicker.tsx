import { useDeferredValue, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import {
  nextCatalogCursor,
  useCatalogGateway,
} from "@/hooks/useCatalogGateway";
import { useCatalogUniverses } from "@/hooks/useCatalogUniverses";
import type { PublicCatalogModel } from "@/services/catalog/public-catalog-gateway";

const PAGE = 24;

/** Busca no catálogo dentro do editor; um toque escolhe o personagem do mês. */
export function ModelPicker({
  used,
  hints,
  onPick,
}: {
  used: ReadonlySet<string>;
  /** Séries que a coleção já tem, para achar o resto do elenco. */
  hints: string[];
  onPick: (model: PublicCatalogModel) => void;
}) {
  const gateway = useCatalogGateway();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const query = useDeferredValue(search.trim());
  const searchable = query === "" || query.length >= 3;
  const categories = useCatalogUniverses();
  const list = useInfiniteQuery({
    queryKey: ["desk-picker", query, category],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      gateway!.listPage(
        {
          search: query || undefined,
          category: category || undefined,
          limit: PAGE,
          cursor: pageParam || undefined,
        },
        signal,
      ),
    getNextPageParam: nextCatalogCursor,
    enabled: gateway !== null && searchable,
    retry: false,
  });
  const rows = list.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <div className="ad-picker">
      <div className="ad-tools">
        <label className="ad-search">
          <span className="sr-only">Buscar no catálogo</span>
          <input
            type="search"
            placeholder="Personagem, série ou código"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <select
          aria-label="Universo"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">Todos os universos</option>
          {categories.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      {hints.length > 0 && (
        <div
          className="hr-chips"
          role="group"
          aria-label="Séries desta coleção"
        >
          {hints.map((hint) => (
            <button
              key={hint}
              type="button"
              aria-pressed={search === hint}
              onClick={() => setSearch(hint)}
            >
              Mais de {hint}
            </button>
          ))}
        </div>
      )}
      {!searchable && <p className="hr-note">Digite pelo menos três letras.</p>}
      {(gateway === null || list.isError) && (
        <p className="ac-fail" role="alert">
          O catálogo não carregou agora.
        </p>
      )}
      {searchable && list.isSuccess && rows.length === 0 && (
        <p className="ad-empty">Nenhum modelo com esse nome.</p>
      )}
      <ul className="ad-choices">
        {rows.map((model) => {
          const name = catalogModelDisplayName(model);
          const taken = used.has(model.slug);
          return (
            <li key={model.id}>
              <button
                type="button"
                disabled={taken}
                onClick={() => onPick(model)}
              >
                <CanonicalCatalogImage
                  src={gateway!.mediaUrl(model.coverStorageKey)}
                  alt=""
                  loading="lazy"
                  imageClassName="h-full w-full object-cover"
                  fallbackLabel=""
                />
                <strong>{name}</strong>
                <span>{taken ? "Já está na coleção" : model.franchise}</span>
              </button>
            </li>
          );
        })}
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
    </div>
  );
}
