import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import { createCanonicalPublicCatalogGateway } from "@/services/catalog/catalog-gateway-provider";
import type { NewClaimItem } from "@/services/collector/collector-service";

const MIN_SEARCH = 3;

/** Busca no catálogo para apontar a peça; quem não acha adiciona pelo nome. */
export function PieceSearch({
  onAdd,
}: {
  onAdd: (item: NewClaimItem) => void;
}) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(text.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [text]);

  const gateway = useMemo(() => {
    try {
      return createCanonicalPublicCatalogGateway(fetch);
    } catch {
      return null;
    }
  }, []);
  const results = useQuery({
    queryKey: ["piece-search", query],
    queryFn: ({ signal }) =>
      gateway!.listPage({ search: query, limit: 8 }, signal),
    enabled: gateway !== null && query.length >= MIN_SEARCH,
    retry: false,
    staleTime: 60_000,
  });
  const typed = text.trim();
  const add = (item: NewClaimItem) => {
    onAdd(item);
    setText("");
    setQuery("");
  };

  return (
    <div className="hr-find">
      <label htmlFor="hr-find">Qual peça você tem?</label>
      <input
        id="hr-find"
        type="search"
        maxLength={80}
        autoComplete="off"
        placeholder="Busque pelo personagem"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {typed.length >= MIN_SEARCH && (
        <>
          <p role="status">
            {results.isFetching || typed !== query
              ? "Buscando no catálogo…"
              : results.isError || gateway === null
                ? "A busca falhou. Você pode adicionar pelo nome."
                : results.data?.items.length
                  ? "Toque na sua peça. Se não for nenhuma, adicione pelo nome."
                  : "Não achamos no catálogo. Adicione pelo nome."}
          </p>
          <ul>
            {typed === query &&
              results.data?.items.map((model) => {
                const title = catalogModelDisplayName(model);
                return (
                  <li key={model.id}>
                    <button
                      type="button"
                      onClick={() =>
                        add({
                          title: title.slice(0, 160),
                          modelSlug: model.slug,
                          approxYear: null,
                        })
                      }
                    >
                      <CanonicalCatalogImage
                        src={gateway?.mediaUrl(model.coverStorageKey) ?? null}
                        alt=""
                        imageClassName="hr-find-image"
                        fallbackClassName="hr-find-image"
                        fallbackLabel=""
                      />
                      <span>
                        <b>{title}</b>
                        {model.franchise}
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
          <button
            type="button"
            className="hr-link"
            onClick={() =>
              add({ title: typed, modelSlug: null, approxYear: null })
            }
          >
            Adicionar “{typed}” pelo nome
          </button>
        </>
      )}
    </div>
  );
}
