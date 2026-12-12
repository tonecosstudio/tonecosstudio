import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Shield } from "lucide-react";
import { Page } from "@/components/layouts/Page";
import { ArcadeHero } from "@/components/arcade/ArcadeLayout";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { PUBLIC_ROUTES, catalogModelDetailsPath } from "@/config/routes";
import {
  approvedPublicRenders,
  isApprovedPublicCover,
  type ApprovedPublicRender,
} from "@/services/catalog/approved-public-renders";
import {
  type PublicCatalogDetail,
  createPublicCatalogGateway,
} from "@/services/catalog/public-catalog-gateway";

export type ApprovedGateway = Pick<
  ReturnType<typeof createPublicCatalogGateway>,
  "getModel" | "mediaUrl"
>;
type ApprovedCard = {
  model: PublicCatalogDetail;
  entry: ApprovedPublicRender;
  url: string;
};
const PAGE_SIZE = 12;

function useApprovedCards(
  gateway: ApprovedGateway | null,
  releases: readonly ApprovedPublicRender[],
) {
  const models = useQuery({
    queryKey: [
      "tonart-approved-renders",
      releases.map((entry) =>
        [entry.modelId, entry.slug, entry.coverStorageKey].join(":"),
      ),
    ],
    queryFn: async ({ signal }) => {
      const responses = await Promise.allSettled(
        releases.map((entry) => gateway!.getModel(entry.slug, signal)),
      );
      return responses.flatMap((result, index): PublicCatalogDetail[] => {
        const entry = releases[index];
        if (
          !entry ||
          result.status !== "fulfilled" ||
          !isApprovedPublicCover(result.value, [entry]) ||
          !gateway!.mediaUrl(entry.coverStorageKey)
        )
          return [];
        return [result.value];
      });
    },
    enabled: releases.length > 0 && gateway !== null,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const cards: ApprovedCard[] = (models.data ?? []).flatMap((model) => {
    const entry = releases.find((candidate) =>
      isApprovedPublicCover(model, [candidate]),
    );
    const url = gateway?.mediaUrl(model.coverStorageKey);
    return entry && url ? [{ model, entry, url }] : [];
  });
  return { models, cards };
}

function ApprovedCardGrid({ cards }: { cards: readonly ApprovedCard[] }) {
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  const shown = cards.filter((card) => !broken.has(card.model.id));
  if (shown.length === 0) {
    return (
      <p role="status" className="text-sm text-[hsl(0,0%,70%)]">
        As imagens desta seleção não estão disponíveis agora. Tente novamente
        mais tarde.
      </p>
    );
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {shown.map(({ model, entry, url }) => (
        <article
          key={model.id}
          onErrorCapture={() => setBroken((old) => new Set([...old, model.id]))}
          className="overflow-hidden border border-[hsl(var(--gold-accent)/0.3)] bg-[hsl(0,0%,7%)]"
        >
          <Link
            to={catalogModelDetailsPath(model.slug)}
            className="group block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]"
          >
            <div className="aspect-[2/3] overflow-hidden bg-[hsl(0,0%,10%)]">
              <CanonicalCatalogImage
                src={url}
                alt={"Render digital de " + model.name}
                imageClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </div>
            <div className="space-y-2 p-4">
              <h2 className="text-sm font-semibold">{model.name}</h2>
              <p className="text-xs text-[hsl(0,0%,70%)]">
                {model.variantName}
              </p>
              <p className="text-xs text-[hsl(0,0%,70%)]">
                Render: {entry.creatorCredit}
              </p>
              <span className="inline-flex items-center gap-2 pt-2 text-xs font-semibold text-[hsl(var(--gold-accent))]">
                Ver detalhes <ArrowRight size={14} aria-hidden="true" />
              </span>
            </div>
          </Link>
        </article>
      ))}
    </div>
  );
}

/** Home: same verified IDs and image error policy, at most four indexed reads. */
export function ApprovedHomeHighlights({
  gateway,
  releases = approvedPublicRenders,
}: {
  gateway: ApprovedGateway | null;
  releases?: readonly ApprovedPublicRender[];
}) {
  const featuredReleases = releases.slice(0, 4);
  const { models, cards } = useApprovedCards(gateway, featuredReleases);
  if (featuredReleases.length === 0) return null;
  return (
    <section
      aria-labelledby="tonart-approved-highlights"
      className="border-y border-[hsl(var(--gold-accent)/0.12)] bg-[hsl(0,0%,5%)] px-6 py-12"
    >
      <div className="mx-auto max-w-6xl">
        <h2
          id="tonart-approved-highlights"
          className="text-xl font-semibold uppercase tracking-[0.08em] text-[hsl(var(--gold-accent))]"
        >
          Seleção do acervo
        </h2>
        <p className="my-5 max-w-3xl text-sm leading-7 text-[hsl(0,0%,70%)]">
          Personagens e modelos selecionados para você explorar.
        </p>
        {models.isPending ? (
          <p role="status" className="text-sm">
            Carregando destaques…
          </p>
        ) : models.isError || gateway === null ? (
          <p role="alert" className="text-sm">
            A seleção está temporariamente indisponível.
          </p>
        ) : (
          <ApprovedCardGrid cards={cards} />
        )}
        <Link
          to={PUBLIC_ROUTES.catalogModels}
          className="mt-7 inline-flex min-h-11 items-center gap-2 border border-[hsl(var(--gold-accent))] px-5 text-sm font-semibold text-[hsl(var(--gold-accent))] hover:bg-[hsl(var(--gold-accent)/0.08)]"
        >
          Ver todos os modelos <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

/**
 * Visual-MVP-only selection, sourced from one approval manifest.
 * Uses at most 12 indexed model-detail GETs for the current approved page,
 * never searches the whole Worker catalog or touches D1 when empty.
 * Every returned model must match the reviewed ID + slug + cover key exactly.
 */
export function ApprovedModelShowcase({
  gateway,
  releases = approvedPublicRenders,
}: {
  gateway: ApprovedGateway | null;
  releases?: readonly ApprovedPublicRender[];
}) {
  const [page, setPage] = useState(0);
  const start = page * PAGE_SIZE;
  const current = releases.slice(start, start + PAGE_SIZE);
  const { models, cards: approvedCards } = useApprovedCards(gateway, current);

  if (releases.length === 0) {
    return (
      <Page
        title="Modelos TONART Studio"
        description="Explore referências digitais de personagens e esculturas no acervo TONART Studio."
      >
        <section className="min-h-[75svh] bg-[hsl(0,0%,4%)] pb-20 text-[hsl(0,0%,94%)]">
          <ArcadeHero
            badge="ACERVO TONART"
            title="MODELOS"
            subtitle="PERSONAGENS E REFERÊNCIAS PARA CONHECER."
            compact
          />
          <div
            role="status"
            className="relative z-10 mx-auto max-w-3xl border-l-2 border-[hsl(var(--gold-accent))] bg-[hsl(0,0%,7%)] px-6 py-9 sm:px-10 sm:py-12"
          >
            <p className="font-mono text-xs uppercase tracking-[0.17em] text-[hsl(var(--gold-accent))]">
              ACERVO TONART
            </p>
            <h2 className="mt-5 text-2xl font-semibold uppercase tracking-wide sm:text-3xl">
              Explore nossas referências
            </h2>
            <p className="mt-5 text-sm leading-7 text-[hsl(0,0%,76%)]">
              As imagens do acervo são referências digitais e não representam
              necessariamente peças físicas já produzidas.
            </p>
            <p className="mt-3 text-sm leading-7 text-[hsl(0,0%,64%)]">
              A seleção de modelos pode mudar conforme novas referências ficam
              disponíveis.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to={PUBLIC_ROUTES.contact}
                className="inline-flex min-h-11 items-center border border-[hsl(0,0%,40%)] px-5 text-sm text-[hsl(0,0%,88%)] hover:border-[hsl(var(--gold-accent))]"
              >
                Entre em contato
              </Link>
            </div>
          </div>
        </section>
      </Page>
    );
  }

  return (
    <Page
      title="Modelos — TONART Studio"
      description="Explore personagens e referências digitais do acervo TONART Studio."
    >
      <section className="min-h-[75svh] bg-[hsl(0,0%,4%)] px-4 pb-20 text-[hsl(0,0%,94%)] sm:px-8">
        <ArcadeHero
          badge="SELEÇÃO TONART"
          title="MODELOS"
          subtitle=">> PERSONAGENS E ESCULTURAS PARA EXPLORAR."
          compact
        />
        <div className="mx-auto max-w-6xl">
          <p className="mb-8 max-w-3xl text-sm leading-7 text-[hsl(0,0%,70%)]">
            Explore personagens e detalhes do acervo. As imagens são
            representações digitais de referência.
          </p>
          {gateway === null ? (
            <p role="alert" className="text-sm">
              O catálogo está temporariamente indisponível.
            </p>
          ) : models.isPending ? (
            <p role="status" className="text-sm">
              Carregando referências…
            </p>
          ) : models.isError ? (
            <p role="alert" className="text-sm">
              Não foi possível carregar as referências agora.
            </p>
          ) : approvedCards.length === 0 ? (
            <p role="status" className="text-sm">
              Nenhuma referência desta seleção está disponível no momento.
            </p>
          ) : (
            <ApprovedCardGrid cards={approvedCards} />
          )}
          {releases.length > PAGE_SIZE ? (
            <nav
              aria-label="Páginas dos modelos"
              className="mt-8 flex justify-between gap-4"
            >
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex min-h-11 items-center gap-2 border px-4 text-sm disabled:opacity-40"
              >
                <ArrowLeft size={16} aria-hidden="true" /> Anterior
              </button>
              <span className="self-center text-sm">
                {page + 1} de {Math.ceil(releases.length / PAGE_SIZE)}
              </span>
              <button
                type="button"
                disabled={start + PAGE_SIZE >= releases.length}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex min-h-11 items-center gap-2 border px-4 text-sm disabled:opacity-40"
              >
                Próxima <ArrowRight size={16} aria-hidden="true" />
              </button>
            </nav>
          ) : null}
          <p className="mt-10 flex items-center gap-2 text-xs text-[hsl(0,0%,63%)]">
            <Shield size={15} aria-hidden="true" /> Catálogo somente para
            consulta. Não há pedidos ou pagamentos nesta página.
          </p>
        </div>
      </section>
    </Page>
  );
}
