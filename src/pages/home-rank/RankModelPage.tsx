import { useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import {
  catalogCharacterName,
  catalogModelDisplayName,
} from "@/components/catalog/CatalogTaxonomy";
import {
  ChooseButton,
  ModelCard,
  TYPE_TAG,
} from "@/components/home-rank/ModelCard";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { ModelCollections } from "@/components/home-rank/ModelCollections";
import { SizeTool } from "@/components/home-rank/SizeTool";
import { WishButton } from "@/components/home-rank/WishButton";
import { SelectionBar } from "@/components/home-rank/SelectionBar";
import {
  homeRankCharacterPath,
  homeRankCatalogPath,
  homeRankModelPath,
  PUBLIC_ROUTES,
} from "@/config/routes";
import { BRAND_NAME } from "@/config/brand";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import type { PublicCatalogDetail } from "@/services/catalog/public-catalog-gateway";

const GALLERY_LIMIT = 24;

function Gallery({ model }: { model: PublicCatalogDetail }) {
  const gateway = useCatalogGateway()!;
  const [active, setActive] = useState(0);
  const gallery = useQuery({
    queryKey: ["home-rank-gallery", model.slug, model.galleryVersion],
    queryFn: ({ signal }) =>
      gateway.listGallery(
        model.slug,
        {
          version: model.galleryVersion,
          limit: GALLERY_LIMIT,
          expectedTotal: model.imageCount,
          expectedCoverStorageKey: model.coverStorageKey,
        },
        signal,
      ),
    enabled: model.galleryVersion > 0,
    retry: false,
    staleTime: 5 * 60_000,
  });
  // Sem galeria (ou se ela falhar), a capa publicada continua valendo.
  const images = gallery.data?.items ?? [];
  const slides = images.length > 0 ? images : [null];
  const name = catalogModelDisplayName(model);
  const track = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);

  const show = (index: number) => {
    const row = track.current;
    row?.scrollTo?.({ left: index * row.clientWidth, behavior: "smooth" });
  };
  // Quem manda é a posição do trilho: vale para o dedo e para as miniaturas.
  const follow = () => {
    const row = track.current;
    if (!row || row.clientWidth === 0) return;
    const next = Math.round(row.scrollLeft / row.clientWidth);
    if (next === active) return;
    setActive(next);
    const strip = thumbs.current;
    const thumb = strip?.children[next] as HTMLElement | undefined;
    if (strip && thumb)
      strip.scrollTo?.({
        left: thumb.offsetLeft - (strip.clientWidth - thumb.offsetWidth) / 2,
        behavior: "smooth",
      });
  };

  return (
    <div className="hr-gallery">
      <div ref={track} className="hr-gallery-main" onScroll={follow}>
        {slides.map((image, index) => {
          const keys = image
            ? [
                image.variantKeys.detail,
                image.variantKeys.card,
                image.variantKeys.thumb,
              ].filter((key): key is string => key !== null)
            : [];
          // A miniatura já está na página: segura o lugar até a foto grande chegar.
          const preview = gateway.mediaUrl(image?.variantKeys.thumb ?? null);
          return (
            <div
              key={index}
              style={
                preview ? { backgroundImage: `url("${preview}")` } : undefined
              }
              onPointerMove={(event) => {
                if (event.pointerType === "touch") return;
                const box = event.currentTarget.getBoundingClientRect();
                event.currentTarget.style.setProperty(
                  "--zx",
                  `${((event.clientX - box.left) / box.width) * 100}%`,
                );
                event.currentTarget.style.setProperty(
                  "--zy",
                  `${((event.clientY - box.top) / box.height) * 100}%`,
                );
              }}
            >
              <CanonicalCatalogImage
                src={gateway.mediaUrl(keys[0] ?? model.coverStorageKey)}
                fallbackSrc={gateway.mediaUrl(keys[1] ?? null)}
                alt={
                  index === 0
                    ? `Referência visual de ${name}`
                    : `Referência visual de ${name}, foto ${index + 1}`
                }
                loading={index === 0 ? "eager" : "lazy"}
                fetchPriority={index === 0 ? "high" : undefined}
                imageClassName="h-full w-full object-contain"
              />
            </div>
          );
        })}
      </div>
      {images.length > 1 && (
        <div
          ref={thumbs}
          className="hr-thumbs"
          role="group"
          aria-label="Fotos da peça"
        >
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              aria-label={`Foto ${index + 1} de ${images.length}`}
              aria-pressed={index === active}
              onClick={() => show(index)}
            >
              <CanonicalCatalogImage
                src={gateway.mediaUrl(
                  image.variantKeys.thumb ?? image.variantKeys.card,
                )}
                alt=""
                imageClassName="h-full w-full object-cover"
                fallbackLabel=""
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function RankModelPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const gateway = useCatalogGateway();
  const query = useQuery({
    queryKey: ["home-rank-model", slug],
    queryFn: ({ signal }) => gateway!.getModel(slug, signal),
    enabled: gateway !== null,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const model = query.data;
  const versions = useQuery({
    queryKey: [
      "home-rank-other-versions",
      model?.characterName,
      model?.franchiseSlug,
    ],
    queryFn: ({ signal }) =>
      gateway!.listCharacterModels(
        {
          name: catalogCharacterName(model!),
          franchiseSlug: model!.franchiseSlug,
          limit: 5,
        },
        signal,
      ),
    enabled: model !== undefined,
    retry: false,
    staleTime: 60_000,
  });
  const others = (versions.data?.items ?? [])
    .filter((item) => item.id !== model?.id)
    .slice(0, 4);
  const siblings = useQuery({
    queryKey: ["home-rank-same-franchise", model?.franchiseSlug],
    queryFn: ({ signal }) =>
      gateway!.browse({ franchise: model!.franchiseSlug, limit: 8 }, signal),
    enabled: model !== undefined && versions.isSuccess && others.length === 0,
    retry: false,
    staleTime: 60_000,
  });
  const related = (siblings.data?.items ?? [])
    .filter((group) => group.representative.id !== model?.id)
    .slice(0, 4);
  const character = model ? catalogCharacterName(model) : "";
  const total = versions.data?.totalModels ?? 0;
  const restricted =
    query.error instanceof Error &&
    query.error.message === "catalog_model_media_restricted";
  const name = model ? catalogModelDisplayName(model) : "Peça do catálogo";

  return (
    <RankChrome
      rank="S"
      title={model ? `${name} — ${BRAND_NAME}` : name}
      // Mesmos dados que `api/modelo-shell.js` serve ao Google.
      description={
        model?.description?.trim()
          ? model.description
          : "Ficha do modelo publicado no catálogo TONART Studio."
      }
      image={(model && gateway?.mediaUrl(model.coverStorageKey)) ?? undefined}
      url={model ? homeRankModelPath(model.slug) : undefined}
      type={model ? "product" : undefined}
      noindex={query.isError}
    >
      <section className="hr-section hr-detail">
        <div className="hr-wrap">
          <Link className="hr-link hr-back" to={PUBLIC_ROUTES.homeRankCatalog}>
            Voltar ao catálogo
          </Link>
          {model ? (
            <div className="hr-detail-grid">
              <Gallery key={model.id} model={model} />
              <div className="hr-detail-info">
                <h1 data-long={name.length > 48}>{name}</h1>
                <p className="hr-lead">
                  <Link
                    className="hr-link"
                    to={homeRankCatalogPath({
                      category: model.categorySlug,
                      franchise: model.franchiseSlug,
                    })}
                  >
                    {model.franchise}
                  </Link>
                  {total > 1 && (
                    <>
                      {", "}
                      <Link
                        className="hr-link"
                        to={homeRankCharacterPath(model.slug)}
                      >
                        {`${total} versões de ${character}`}
                      </Link>
                    </>
                  )}
                </p>
                {model.description && <p>{model.description}</p>}
                <dl className="hr-summary">
                  <div>
                    <dt>Formato</dt>
                    <dd>
                      {(model.pieceType && TYPE_TAG[model.pieceType]) ??
                        "Estatueta"}
                    </dd>
                  </div>
                  <div>
                    <dt>Tamanho</dt>
                    <dd>Por escala ou por altura, você escolhe</dd>
                  </div>
                  <div>
                    <dt>Acabamento</dt>
                    <dd>
                      Pintura à mão nas cores que você quiser, ou sem pintura
                    </dd>
                  </div>
                  {model.heightCm ? (
                    <div>
                      <dt>Altura da estatueta</dt>
                      <dd>{model.heightCm.toLocaleString("pt-BR")} cm</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Preço</dt>
                    <dd>Sob orçamento</dd>
                  </div>
                  <div>
                    <dt>Código</dt>
                    <dd>{model.code}</dd>
                  </div>
                </dl>
                <p className="hr-note">
                  A imagem é uma referência, inclusive nas cores: diga no
                  orçamento como quer a pintura. A peça final pode variar
                  conforme escala e acabamento.
                </p>
                <ModelCollections model={model} />
                {/* No celular, esta faixa fica presa embaixo da tela. */}
                <div className="hr-buy">
                  <ChooseButton
                    model={model}
                    className="hr-button hr-choose-big"
                  />
                  <WishButton model={model} label />
                </div>
              </div>
            </div>
          ) : query.isError || gateway === null ? (
            <div className="hr-empty" role="alert">
              <p>
                {restricted
                  ? "Esta peça está em revisão e não pode ser mostrada agora."
                  : "Não conseguimos abrir esta peça. Ela pode ter saído do catálogo."}
              </p>
              {!restricted && gateway && (
                <button
                  type="button"
                  className="hr-button"
                  onClick={() => void query.refetch()}
                >
                  Tentar de novo
                </button>
              )}
            </div>
          ) : (
            <p role="status">Abrindo a peça…</p>
          )}
        </div>
      </section>
      {model && <SizeTool key={model.slug} pieceCm={model.heightCm} />}
      {model && gateway && others.length > 0 && (
        <section className="hr-section" aria-labelledby="hr-others">
          <div className="hr-wrap">
            <div className="hr-head">
              <h2 id="hr-others">Outras versões de {character}</h2>
              <Link className="hr-link" to={homeRankCharacterPath(model.slug)}>
                Ver todas
              </Link>
            </div>
            <ul className="hr-models">
              {others.map((item) => (
                <ModelCard
                  key={item.id}
                  model={item}
                  to={homeRankModelPath(item.slug)}
                  mediaUrl={gateway.mediaUrl}
                />
              ))}
            </ul>
          </div>
        </section>
      )}
      {model && gateway && others.length === 0 && related.length > 0 && (
        <section className="hr-section" aria-labelledby="hr-related">
          <div className="hr-wrap">
            <div className="hr-head">
              <h2 id="hr-related">Mais de {model.franchise}</h2>
              <Link
                className="hr-link"
                to={homeRankCatalogPath({
                  category: model.categorySlug,
                  franchise: model.franchiseSlug,
                })}
              >
                Ver todas
              </Link>
            </div>
            <ul className="hr-models">
              {related.map(({ representative: item, modelCount }) => (
                <ModelCard
                  key={item.id}
                  model={item}
                  versions={modelCount}
                  to={
                    modelCount > 1
                      ? homeRankCharacterPath(item.slug)
                      : homeRankModelPath(item.slug)
                  }
                  mediaUrl={gateway.mediaUrl}
                />
              ))}
            </ul>
          </div>
        </section>
      )}
      <SelectionBar />
    </RankChrome>
  );
}
