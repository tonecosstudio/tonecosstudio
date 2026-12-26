import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import {
  catalogCharacterName,
  catalogModelDisplayName,
} from "@/components/catalog/CatalogTaxonomy";
import {
  nextCatalogCursor,
  useCatalogGateway,
} from "@/hooks/useCatalogGateway";
import {
  MIN_BROWSE_SEARCH,
  type PublicCatalogModel,
} from "@/services/catalog/public-catalog-gateway";
import type { NewClaimItem } from "@/services/collector/collector-service";

/**
 * Busca no catálogo para apontar a peça, o personagem procurado primeiro; quem
 * não acha adiciona pelo nome.
 */
export function PieceSearch({
  onAdd,
}: {
  onAdd: (item: NewClaimItem) => void;
}) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  /** Personagem com várias versões, aberto para escolher qual é a peça. */
  const [character, setCharacter] = useState<PublicCatalogModel | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(text.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [text]);

  const gateway = useCatalogGateway();
  const results = useQuery({
    queryKey: ["piece-search", query],
    queryFn: ({ signal }) =>
      gateway!.browse({ search: query, limit: 8 }, signal),
    enabled: gateway !== null && query.length >= MIN_BROWSE_SEARCH,
    retry: false,
    staleTime: 60_000,
  });
  const versions = useInfiniteQuery({
    queryKey: [
      "piece-versions",
      character?.characterName,
      character?.franchiseSlug,
    ],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      gateway!.listCharacterModels(
        {
          name: catalogCharacterName(character!),
          franchiseSlug: character!.franchiseSlug,
          limit: 24,
          cursor: pageParam || undefined,
        },
        signal,
      ),
    getNextPageParam: nextCatalogCursor,
    enabled: gateway !== null && character !== null,
    retry: false,
    staleTime: 60_000,
  });
  const typed = text.trim();
  const groups = typed === query ? (results.data?.items ?? []) : [];
  const add = (item: NewClaimItem) => {
    onAdd(item);
    setText("");
    setQuery("");
    setCharacter(null);
  };
  const addModel = (model: PublicCatalogModel) =>
    add({
      title: catalogModelDisplayName(model).slice(0, 160),
      modelSlug: model.slug,
      approxYear: null,
    });

  const card = (
    model: PublicCatalogModel,
    title: string,
    detail: string,
    choose: () => void,
  ) => (
    <li key={model.id}>
      <button type="button" onClick={choose}>
        <CanonicalCatalogImage
          src={gateway?.mediaUrl(model.coverStorageKey) ?? null}
          alt=""
          imageClassName="hr-find-image"
          fallbackClassName="hr-find-image"
          fallbackLabel=""
        />
        <span>
          <b>{title}</b>
          {detail}
        </span>
      </button>
    </li>
  );

  const status = character
    ? versions.isPending
      ? "Abrindo as versões…"
      : versions.isError
        ? "As versões não carregaram. Você pode adicionar pelo nome."
        : `Qual versão de ${catalogCharacterName(character)} é a sua?`
    : results.isFetching || typed !== query
      ? "Buscando no catálogo…"
      : results.isError || gateway === null
        ? "A busca falhou. Você pode adicionar pelo nome."
        : groups.length
          ? "Toque na sua peça. Se não for nenhuma, adicione pelo nome."
          : "Não achamos no catálogo. Adicione pelo nome.";
  const byName = character ? catalogCharacterName(character) : typed;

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
        onChange={(event) => {
          setText(event.target.value);
          setCharacter(null);
        }}
      />
      {typed.length >= MIN_BROWSE_SEARCH && (
        <>
          <p role="status">{status}</p>
          <ul>
            {character
              ? versions.data?.pages
                  .flatMap((page) => page.items)
                  .map((model) =>
                    card(
                      model,
                      catalogModelDisplayName(model),
                      model.franchise,
                      () => addModel(model),
                    ),
                  )
              : groups.map(({ representative: model, modelCount }) =>
                  modelCount > 1
                    ? card(
                        model,
                        catalogCharacterName(model),
                        `${model.franchise}, ${modelCount} versões`,
                        () => setCharacter(model),
                      )
                    : card(
                        model,
                        catalogModelDisplayName(model),
                        model.franchise,
                        () => addModel(model),
                      ),
                )}
          </ul>
          <div className="hr-find-actions">
            {character && versions.hasNextPage && (
              <button
                type="button"
                className="hr-link"
                disabled={versions.isFetchingNextPage}
                onClick={() => void versions.fetchNextPage()}
              >
                Mais versões
              </button>
            )}
            {character && (
              <button
                type="button"
                className="hr-link"
                onClick={() => setCharacter(null)}
              >
                Voltar aos resultados
              </button>
            )}
            <button
              type="button"
              className="hr-link"
              onClick={() =>
                add({
                  title: byName.slice(0, 160),
                  modelSlug: null,
                  approxYear: null,
                })
              }
            >
              Adicionar “{byName}” pelo nome
            </button>
          </div>
        </>
      )}
    </div>
  );
}
