import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { CatalogCopyLink } from "@/components/catalog/CatalogCopyLink";
import {
  catalogModelDisplayName,
  catalogTagGroupsFromPublicTags,
  catalogTagSearchParams,
  CatalogCardIdentity,
  CatalogCardMediaFrame,
  CatalogCardTagRow,
  CatalogModelCardShell,
} from "@/components/catalog/CatalogTaxonomy";
import type { CatalogTag } from "@/types/catalog-tags";
import {
  CATALOG_BROWSING_SCOPE_KEYS,
  useCatalogBrowsing,
} from "@/services/catalog/catalog-browsing-context";
import {
  MAX_CANONICAL_SELECTION,
  toggleCanonicalSelection,
} from "@/services/catalog/public-catalog-selection";
import { Page } from "@/components/layouts/Page";
import { ArcadeSectionTitle } from "@/components/arcade/ArcadeLayout";
import { PUBLIC_ROUTES, catalogModelDetailsPath } from "@/config/routes";
import {
  isCatalogMediaUnderReview,
  isCatalogPublicMvpEnabled,
} from "@/config/catalog-public-mvp";
import { createCanonicalPublicCatalogGateway } from "@/services/catalog/catalog-gateway-provider";
import {
  validCatalogSlug,
  type PublicCatalogModel,
} from "@/services/catalog/public-catalog-gateway";
import { ApprovedModelShowcase } from "./catalog/ApprovedModelShowcase";

const PAGE_SIZE = 36;
const CATALOG_GRID_CLASS =
  "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 md:gap-4 2xl:gap-5";

/** A grade endereça a variante leve; a chave canônica (card) segue pros destaques. */
function thumbCoverKey(key: string | null): string | null {
  return key && key.endsWith("/card.webp")
    ? key.slice(0, -"card.webp".length) + "thumb.webp"
    : key;
}

function ModelCover({
  model,
  mediaUrl,
}: {
  model: PublicCatalogModel;
  mediaUrl: (key: string | null) => string | null;
}) {
  const url = model.telegramPreview
    ? model.telegramPreview.cover
      ? "/catalogo-api" + model.telegramPreview.cover
      : null
    : mediaUrl(thumbCoverKey(model.coverStorageKey));
  return (
    <CatalogCardMediaFrame imageCount={model.imageCount}>
      <CanonicalCatalogImage
        src={url}
        alt={"Imagem de referência: " + model.name}
        imageClassName="h-full w-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none sm:p-3"
      />
    </CatalogCardMediaFrame>
  );
}

/**
 * The list sent the visitor here with its filter search in the navigation
 * state. Keep only the catalog scope keys the detail page itself accepts,
 * so "Voltar ao catálogo" and the model links below hand the details page
 * a return path it can validate — the grouped list with filters intact.
 */
function catalogReturnSearchFromState(state: unknown): string {
  if (!state || typeof state !== "object" || Array.isArray(state)) return "";
  const raw = (state as Record<string, unknown>).catalogReturnSearch;
  if (typeof raw !== "string" || raw.length > 1024) return "";
  const source = new URLSearchParams(raw);
  const filters = new URLSearchParams();
  for (const key of CATALOG_BROWSING_SCOPE_KEYS) {
    const value = source.get(key)?.trim();
    if (value) filters.set(key, value);
  }
  return filters.toString();
}

/**
 * Level 2 of the grouped showcase (owner decision, 2026-12-21): the
 * models of ONE character, one card per model — each collected post is a
 * distinct model (pose/version), with its own detail page and gallery
 * (level 3, unchanged). The route is anchored on the representative
 * model's slug; the group itself is the bridge key (normalized name +
 * franchise) read back from that model, so the page never trusts a
 * hand-typed character identity. Quote selection stays per model, behind
 * the same commercial gate as the selection panel on the list.
 */
export default function CatalogCharacterModelsArcade() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { selectedModels, setSelectedModels } = useCatalogBrowsing();
  const [paging, setPaging] = useState<{
    slug: string;
    cursors: Array<string | undefined>;
    index: number;
  }>({ slug: "", cursors: [undefined], index: 0 });

  const returnSearch = catalogReturnSearchFromState(location.state);
  const catalogHref = returnSearch
    ? PUBLIC_ROUTES.catalogModels + "?" + returnSearch
    : PUBLIC_ROUTES.catalogModels;

  const mediaUnderReview = isCatalogMediaUnderReview();
  const publicReadOnly =
    import.meta.env.VITE_PREVIEW_READ_ONLY === "true" &&
    isCatalogPublicMvpEnabled();
  const publicationBlocked = publicReadOnly && mediaUnderReview;

  const gateway = useMemo(() => {
    try {
      return createCanonicalPublicCatalogGateway(fetch);
    } catch {
      return null;
    }
  }, []);

  const validSlug = Boolean(slug) && validCatalogSlug(slug ?? "");

  const representative = useQuery({
    queryKey: ["tonecos-catalog-character", slug],
    queryFn: ({ signal }) => gateway!.getModel(slug!, signal),
    enabled: gateway !== null && validSlug && !publicationBlocked,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const character = representative.data;

  const activePage =
    paging.slug === slug
      ? paging
      : { slug: slug ?? "", cursors: [undefined], index: 0 };
  const cursor = activePage.cursors[activePage.index];

  const models = useQuery({
    queryKey: ["tonecos-catalog-character-models", slug, cursor],
    queryFn: ({ signal }) =>
      gateway!.listCharacterModels(
        {
          name: character!.name,
          franchiseSlug: character!.franchiseSlug,
          limit: PAGE_SIZE,
          cursor,
        },
        signal,
      ),
    enabled:
      gateway !== null && character !== undefined && !publicationBlocked,
    retry: false,
    staleTime: 60 * 1000,
  });

  const rows = models.data?.items ?? [];
  // One already fetched, bounded page: the detail page's previous/next
  // navigation reuses exactly these sibling slugs, like the list's did.
  const pageSlugs =
    rows.length > 1 &&
    rows.length <= 36 &&
    rows.every((item) => !item.telegramPreview) &&
    rows.every((item) => validCatalogSlug(item.slug))
      ? rows.map((item) => item.slug)
      : [];

  function toggleSelected(model: PublicCatalogModel) {
    setSelectedModels((current) => toggleCanonicalSelection(current, model));
  }

  function applyCanonicalTag(model: PublicCatalogModel, tag: CatalogTag) {
    navigate(
      PUBLIC_ROUTES.catalogModels +
        "?" +
        catalogTagSearchParams(model, tag).toString(),
    );
  }

  // Prevent a cursor that points back to an already visited page from
  // trapping visitors in a multi-page loop, like the grouped list does.
  const repeatedCursor = Boolean(
    models.data?.nextCursor &&
      activePage.cursors
        .slice(0, activePage.index + 1)
        .includes(models.data.nextCursor),
  );
  const canGoNext =
    models.isSuccess && Boolean(models.data?.nextCursor) && !repeatedCursor;

  function goNext() {
    if (!canGoNext || !models.data?.nextCursor) return;
    setPaging({
      slug: slug ?? "",
      cursors: [
        ...activePage.cursors.slice(0, activePage.index + 1),
        models.data.nextCursor,
      ],
      index: activePage.index + 1,
    });
  }

  function goBack() {
    if (activePage.index === 0) return;
    setPaging({ ...activePage, index: activePage.index - 1 });
  }

  // The public read-only gallery reads exclusively from reviewed cover
  // IDs, exactly like the grouped list: an empty manifest still shows the
  // editorial pre-MVP state with zero requests.
  if (publicationBlocked) return <ApprovedModelShowcase gateway={gateway} />;

  const displayName = character
    ? catalogModelDisplayName(character)
    : undefined;

  // Per-character description (SEO D3): the same sentence the served
  // shell (api/personagem-shell.js) injects from the same data — name,
  // franchise and the group's real model count — so served and rendered
  // metadata agree. Until the group's count lands, the generic
  // sentence below is the honest fallback.
  const characterDescription =
    character && models.data
      ? `Modelos de ${displayName ?? character.name} (${character.franchise}): ${models.data.totalModels} ${models.data.totalModels === 1 ? "modelo" : "modelos"} do acervo TONART Studio — cada modelo é uma referência distinta, com a sua própria galeria.`
      : "Modelos de um personagem do acervo TONART Studio: cada modelo é uma referência distinta, com a sua própria galeria.";

  return (
    <Page
      title={
        displayName ? `Modelos de ${displayName}` : "Personagem do catálogo"
      }
      description={characterDescription}
      keywords={["tonart", "esculturas", "modelos", "personagem"]}
    >
      <section className="min-h-[80vh] bg-[hsl(0,0%,4%)] pb-20 text-[hsl(0,0%,94%)]">
        <div className="relative z-10 mx-auto mt-2 w-full max-w-[1600px] px-4 md:px-6 xl:px-8">
          <Link
            to={catalogHref}
            className="mt-4 inline-flex min-h-11 items-center gap-2 border border-[hsl(0,0%,28%)] px-3 text-xs font-semibold text-[hsl(0,0%,88%)] hover:border-[hsl(var(--gold-accent))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--gold-accent))]"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Voltar ao catálogo
          </Link>

          {gateway === null ? (
            <div
              role="status"
              className="mt-6 rounded-none border border-[hsl(0,0%,15%)] bg-[hsl(0,0%,7%)] p-8"
            >
              <h3 className="text-xl">Catálogo temporariamente indisponível</h3>
              <p className="mt-2 max-w-xl text-sm text-[hsl(0,0%,56%)]">
                Não foi possível acessar os modelos agora. Tente novamente mais
                tarde.
              </p>
            </div>
          ) : !validSlug ? (
            <p
              role="status"
              className="mt-6 rounded-none bg-[hsl(0,0%,7%)] p-7 text-sm"
            >
              Personagem inválido. Volte ao catálogo e escolha um personagem.
            </p>
          ) : representative.isPending ? (
            <p role="status" className="mt-6 p-7 text-sm">
              Carregando o personagem…
            </p>
          ) : representative.isError || !character ? (
            <div
              role="alert"
              className="mt-6 rounded-none border border-[hsl(0,0%,15%)] bg-[hsl(0,0%,7%)] p-7"
            >
              <h3 className="text-lg">
                Não foi possível carregar este personagem.
              </h3>
              <p className="mt-2 text-sm text-[hsl(0,0%,56%)]">
                Verifique sua conexão e tente novamente em instantes.
              </p>
              <button
                type="button"
                onClick={() => void representative.refetch()}
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-none border border-[hsl(var(--gold-accent))] px-4 text-sm hover:bg-[hsl(var(--gold-accent)/0.08)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--gold-accent))]"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <>
              <div className="mb-4 mt-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <ArcadeSectionTitle>
                    {displayName ?? character.name}
                  </ArcadeSectionTitle>
                  <p className="mt-2 text-sm text-[hsl(0,0%,62%)]">
                    {character.category} · {character.franchise}
                  </p>
                  {models.isSuccess && models.data && (
                    <p className="mt-1 text-sm text-[hsl(0,0%,62%)]">
                      {models.data.totalModels}{" "}
                      {models.data.totalModels === 1 ? "modelo" : "modelos"}{" "}
                      deste personagem
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <p
                    className="text-sm text-[hsl(0,0%,75%)]"
                    aria-live="polite"
                  >
                    {publicReadOnly
                      ? "Referências salvas"
                      : "Minha seleção"}
                    : {selectedModels.length}/{MAX_CANONICAL_SELECTION}
                  </p>
                  {selectedModels.length > 0 &&
                  import.meta.env.VITE_TONECOS_COMMERCIAL_MVP ===
                    "true" ? (
                    <Link
                      to={PUBLIC_ROUTES.quoteRequest}
                      className="inline-flex min-h-11 items-center justify-center bg-[hsl(var(--gold-accent))] px-4 text-sm font-semibold text-black hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      Solicitar orçamento dos modelos
                    </Link>
                  ) : null}
                </div>
              </div>

              {models.isPending ? (
                <p role="status" className="p-7 text-sm">
                  Carregando os modelos do personagem…
                </p>
              ) : models.isError ? (
                <div
                  role="alert"
                  className="rounded-none border border-[hsl(0,0%,15%)] bg-[hsl(0,0%,7%)] p-7"
                >
                  <h3 className="text-lg">
                    Não foi possível consultar os modelos.
                  </h3>
                  <p className="mt-2 text-sm text-[hsl(0,0%,56%)]">
                    Verifique sua conexão e tente novamente em instantes.
                  </p>
                  <button
                    type="button"
                    onClick={() => void models.refetch()}
                    className="mt-4 inline-flex min-h-11 items-center justify-center rounded-none border border-[hsl(var(--gold-accent))] px-4 text-sm hover:bg-[hsl(var(--gold-accent)/0.08)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--gold-accent))]"
                  >
                    Tentar novamente
                  </button>
                </div>
              ) : rows.length === 0 ? (
                <div
                  role="status"
                  className="border border-[hsl(0,0%,15%)] bg-[hsl(0,0%,7%)] p-6 sm:p-8"
                >
                  <p className="text-sm leading-relaxed text-[hsl(0,0%,75%)]">
                    Nenhum modelo publicado deste personagem no momento.
                  </p>
                </div>
              ) : (
                <div className={CATALOG_GRID_CLASS}>
                  {rows.map((model) => {
                    const modelDisplayName = catalogModelDisplayName(model);
                    const isSelected = selectedModels.some(
                      (item) => item.id === model.id,
                    );
                    const tagGroups = catalogTagGroupsFromPublicTags(
                      model.tags ?? [],
                      (tag) => applyCanonicalTag(model, tag),
                    );
                    return (
                      <CatalogModelCardShell
                        key={model.id}
                        selected={isSelected}
                      >
                        <div className="flex h-full flex-col">
                          <Link
                            to={catalogModelDetailsPath(model.slug)}
                            state={{
                              catalogReturnSearch: returnSearch,
                              catalogSiblingSlugs: pageSlugs,
                            }}
                            aria-label={"Ver detalhes de " + model.name}
                            className="block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--gold-accent))]"
                          >
                            <ModelCover
                              model={model}
                              mediaUrl={(key) => gateway.mediaUrl(key)}
                            />
                            <div className="p-3 pb-1 md:px-4 md:pt-4">
                              <CatalogCardIdentity name={modelDisplayName} />
                              {model.variantName ? (
                                <p className="mt-0.5 break-words text-xs text-[hsl(0,0%,62%)]">
                                  {model.variantName}
                                </p>
                              ) : null}
                            </div>
                          </Link>
                          {!model.telegramPreview && (
                            <CatalogCopyLink
                              slug={model.slug}
                              className="mx-3 mb-3"
                            />
                          )}
                          <CatalogCardTagRow
                            label={"Filtros de " + model.name}
                            groups={tagGroups}
                            provisionalLabel={false}
                          />
                          {import.meta.env.VITE_TONECOS_COMMERCIAL_MVP ===
                            "true" &&
                            !publicReadOnly &&
                            !model.telegramPreview && (
                              <button
                                type="button"
                                onClick={() => toggleSelected(model)}
                                disabled={
                                  !isSelected &&
                                  selectedModels.length >=
                                    MAX_CANONICAL_SELECTION
                                }
                                aria-pressed={isSelected}
                                className="mx-3 mb-3 inline-flex min-h-11 items-center justify-center border border-[hsl(0,0%,25%)] px-2 text-xs font-medium hover:border-[hsl(var(--gold-accent))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40"
                              >
                                {isSelected
                                  ? "Remover da seleção"
                                  : "Adicionar à seleção"}
                              </button>
                            )}
                        </div>
                      </CatalogModelCardShell>
                    );
                  })}
                </div>
              )}

              {models.isSuccess && repeatedCursor && (
                <p
                  role="status"
                  className="mt-5 text-center text-sm text-[hsl(0,0%,56%)]"
                >
                  Esta sequência de páginas retornaria a uma página já
                  visitada. Volte ou escolha outro personagem para continuar.
                </p>
              )}

              {models.isSuccess &&
                (activePage.index > 0 || !!models.data.nextCursor) && (
                  <nav
                    aria-label="Páginas dos modelos do personagem"
                    className="mt-10 flex flex-wrap items-center justify-center gap-3 border-t border-[hsl(0,0%,16%)] pt-7 sm:gap-5"
                  >
                    <button
                      type="button"
                      onClick={goBack}
                      disabled={activePage.index === 0}
                      aria-label="Página anterior"
                      className="inline-flex min-h-12 items-center gap-2 rounded-none border border-[hsl(0,0%,36%)] px-5 text-sm font-semibold text-[hsl(0,0%,90%)] hover:border-[hsl(var(--gold-accent))] disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ArrowLeft size={16} aria-hidden="true" />
                      <span className="hidden sm:inline">Anterior</span>
                    </button>
                    <span className="min-w-24 text-center font-mono text-sm font-semibold text-[hsl(var(--gold-accent))]">
                      Página {activePage.index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={goNext}
                      disabled={!canGoNext}
                      aria-label="Próxima página"
                      className="inline-flex min-h-12 items-center gap-2 rounded-none border border-[hsl(var(--gold-accent))] bg-[hsl(var(--gold-accent))] px-5 text-sm font-bold text-[hsl(0,0%,5%)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <span className="hidden sm:inline">Próxima</span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </nav>
                )}
            </>
          )}
        </div>
      </section>
    </Page>
  );
}
