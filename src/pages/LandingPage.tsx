import { Link, useNavigate } from "react-router-dom";
import { BRAND_NAME, BRAND_SHORT_NAME } from "@/config/brand";
import {
  isCatalogMediaUnderReview,
  isCatalogPublicMvpEnabled,
} from "@/config/catalog-public-mvp";
import {
  ArrowRight,
  Crosshair,
  Eye,
  Mail,
  Shield,
  Trophy,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Page } from "@/components/layouts/Page";
import {
  ArcadeCTA,
  ArcadeSectionTitle,
} from "@/components/arcade/ArcadeLayout";
import { CollectorBenefits } from "@/components/arcade/CollectorBenefits";
import {
  isTonartCoinsPubliclyVisible,
  isTonartPreorderEntryPubliclyVisible,
} from "@/config/tonart-launch-visibility";
import { FloatingParticles } from "@/components/arcade/ArcadeEffects";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import {
  catalogModelDisplayName,
  catalogTagGroupsFromPublicTags,
  catalogTagSearchParams,
  CatalogCardIdentity,
  CatalogCardTagRow,
  CatalogModelCardShell,
} from "@/components/catalog/CatalogTaxonomy";
import { PUBLIC_ROUTES, catalogModelDetailsPath } from "@/config/routes";
import { CANONICAL_CATALOG_API_BASE } from "@/config/canonical-catalog-endpoint";
import { createPublicCatalogGateway } from "@/services/catalog/public-catalog-gateway";
import { approvedPublicRenders } from "@/services/catalog/approved-public-renders";
import { ApprovedHomeHighlights } from "./catalog/ApprovedModelShowcase";

// ─── TYPEWRITER ──────────────────────────────────────────────────────

function TypewriterText({ text, delay = 0 }: { text: string; delay?: number }) {
  const [displayed, setDisplayed] = useState("");
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const timeout = setTimeout(() => setStarted(true), delay);
    return () => clearTimeout(timeout);
  }, [delay]);

  useEffect(() => {
    if (!started) return;
    let i = 0;
    const interval = setInterval(() => {
      setDisplayed(text.slice(0, i + 1));
      i++;
      if (i >= text.length) clearInterval(interval);
    }, 40);
    return () => clearInterval(interval);
  }, [started, text]);

  return (
    <span>
      {displayed}
      <span className="animate-[blink_1s_step-end_infinite] border-r-2 border-[hsl(var(--gold-accent))] ml-0.5">
        &nbsp;
      </span>
    </span>
  );
}
// ─── PARALLAX GRID ───────────────────────────────────────────────────

function ParallaxGrid({ scrollY }: { scrollY: number }) {
  return (
    <div
      className="absolute inset-0 opacity-[0.04] pointer-events-none"
      style={{
        backgroundImage: `
          linear-gradient(hsl(var(--gold-accent) / 0.4) 1px, transparent 1px),
          linear-gradient(90deg, hsl(var(--gold-accent) / 0.4) 1px, transparent 1px)
        `,
        backgroundSize: "60px 60px",
        transform: `translateY(${scrollY * 0.1}px)`,
      }}
    />
  );
}

function StatCounter({
  value,
  label,
  icon: Icon,
}: {
  value: string;
  label: string;
  icon: LucideIcon;
}) {
  return (
    <div className="group text-center">
      <div className="mx-auto mb-2.5 flex h-14 w-14 items-center justify-center border border-[hsl(var(--gold-accent)/0.35)] bg-[hsl(var(--gold-accent)/0.03)] transition-all duration-500 group-hover:border-[hsl(var(--gold-accent))] group-hover:bg-[hsl(var(--gold-accent)/0.08)] group-hover:shadow-[0_0_20px_hsl(var(--gold-accent)/0.15)]">
        <Icon className="h-6 w-6 text-[hsl(var(--gold-accent))]" />
      </div>
      <p
        className="text-[clamp(1.125rem,5vw,1.5rem)] leading-tight tracking-[0.04em] text-[hsl(0,0%,95%)] sm:text-2xl sm:tracking-[0.08em] md:text-3xl"
        style={{ fontFamily: "'Bebas Neue', Impact, sans-serif" }}
      >
        {value}
      </p>
      <p
        className="mt-1 text-[8px] uppercase tracking-[0.08em] text-[hsl(0,0%,40%)] min-[360px]:text-[9px] sm:text-[10px] sm:tracking-[0.12em]"
        style={{ fontFamily: "'Press Start 2P', monospace" }}
      >
        {label}
      </p>
    </div>
  );
}

// Preserve the commercial copy outside the public read-only catalog.
export function landingCopyForMode(publicReadOnly: boolean) {
  return publicReadOnly
    ? {
        description:
          "Explore personagens, esculturas e referências digitais para inspirar sua próxima peça colecionável.",
        ctaTitle: "CONHEÇA O ACERVO",
        ctaDescription:
          "Explore personagens e referências do acervo. Para conversar sobre uma ideia, fale diretamente com o estúdio.",
      }
    : {
        description:
          "Plataforma de colecionáveis artesanais premium. Escolha, acompanhe e colecione peças exclusivas feitas à mão.",
        ctaTitle: "READY PLAYER?",
        ctaDescription:
          "Entre para o esquadrão de colecionadores. Peças exclusivas, produção artesanal e acompanhamento total.",
      };
}

// Editorial exclusions apply only to Home, never to the catalog or media.
const HOME_EXCLUDED_MODEL_IDS = new Set([
  "mdl_20fd1bcacf1504630f1d", // Malevola
  "mdl_93be42fe77b0641688f3", // Morrigan
  "mdl_f49a9e4caa5e19646979", // Lilith
]);
const homeApprovedRenders = approvedPublicRenders.filter(
  (entry) => !HOME_EXCLUDED_MODEL_IDS.has(entry.modelId),
);

// ─── MAIN LANDING PAGE ───────────────────────────────────────────────

export default function LandingPage() {
  const navigate = useNavigate();
  const publicReadOnly =
    import.meta.env.VITE_PREVIEW_READ_ONLY === "true" &&
    isCatalogPublicMvpEnabled();
  const landingCopy = landingCopyForMode(publicReadOnly);
  const commercialMvpAvailable =
    import.meta.env.VITE_TONECOS_COMMERCIAL_MVP === "true" &&
    import.meta.env.VITE_PREVIEW_READ_ONLY === "false" &&
    !isCatalogPublicMvpEnabled();
  const coinsAvailable = commercialMvpAvailable;
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // The publication-review build has no approved photographs. Avoid a
  // pointless Worker/D1 recent query on every Home visit while preserving
  // direct catalog browsing and the eventual release after approval.
  const catalogMediaOnHold = isCatalogMediaUnderReview();
  const hasApprovedRenders =
    catalogMediaOnHold && homeApprovedRenders.length > 0;

  // Use the existing indexed recent-publications endpoint, not an
  // alphabetical catalog page or a client-side full-acervo scan.
  const gateway = useMemo(() => {
    if (!CANONICAL_CATALOG_API_BASE) return null;
    try {
      return createPublicCatalogGateway(CANONICAL_CATALOG_API_BASE, fetch);
    } catch {
      return null;
    }
  }, []);
  // Fetch one bounded indexed window so quarantined recent covers do not
  // leave the six-card Home showcase empty while eligible models follow.
  // No full-catalog read, cursor walk or fallback catalog is involved.
  const modelsQuery = useQuery({
    queryKey: ["tonecos-landing-recent-models", 24],
    queryFn: ({ signal }) => gateway!.listRecent(24, signal),
    enabled: gateway !== null && !catalogMediaOnHold,
    retry: false,
    staleTime: 60 * 1000,
  });
  const models =
    modelsQuery.data
      ?.filter((model) => !HOME_EXCLUDED_MODEL_IDS.has(model.id))
      .slice(0, 6) ?? [];
  const isCatalogLoading =
    gateway !== null && !catalogMediaOnHold && modelsQuery.isPending;
  const hasCatalogError =
    !catalogMediaOnHold && (gateway === null || modelsQuery.isError);
  const hasCatalogData = models.length > 0;
  const catalogStatus = hasApprovedRenders
    ? "Destaques do acervo"
    : catalogMediaOnHold
      ? "Novidades em preparação"
      : isCatalogLoading
        ? "Carregando referências"
        : hasCatalogError
          ? "Acervo temporariamente indisponível"
          : hasCatalogData
            ? "Referências publicadas"
            : "Novidades em preparação";
  // This is the bounded six-model showcase, not the total catalog count.
  const featuredCount = modelsQuery.isSuccess ? String(models.length) : "—";

  return (
    <Page
      title={BRAND_NAME}
      description={landingCopy.description}
      keywords={[
        "colecionáveis",
        "premium",
        "artesanal",
        "figuras",
        "estátuas",
        "tonart",
      ]}
    >
      {/* ═══ HERO ═══ */}
      <section className="relative flex min-h-[88svh] flex-col items-center justify-center overflow-hidden py-12 sm:py-16">
        <ParallaxGrid scrollY={scrollY} />
        <FloatingParticles />

        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-[800px] w-[800px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.06]"
          style={{
            background:
              "radial-gradient(circle, hsl(var(--gold-accent)), transparent 70%)",
          }}
        />

        <div className="relative z-10 mx-auto max-w-5xl px-6 text-center">
          <div
            className="mb-6 inline-flex items-center gap-2 border border-[hsl(var(--gold-accent)/0.3)] bg-[hsl(var(--gold-accent)/0.05)] px-4 py-2 animate-fade-in"
            role="status"
            aria-live="polite"
          >
            <div
              className={
                "h-2 w-2 rounded-full " +
                (isCatalogLoading && !catalogMediaOnHold
                  ? "animate-pulse bg-[hsl(var(--gold-accent))]"
                  : hasCatalogError
                    ? "bg-amber-500"
                    : "bg-[hsl(var(--gold-accent))]")
              }
            />
            <span
              className="text-[9px] uppercase tracking-[0.3em] text-[hsl(var(--gold-accent))]"
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              {catalogStatus}
            </span>
          </div>

          <h1 className="mb-5">
            <span
              className="block text-[clamp(3.5rem,14vw,9rem)] font-black leading-none tracking-[clamp(0.08em,2vw,0.15em)] lg:text-[9rem]"
              style={{
                fontFamily: "'Bebas Neue', Impact, sans-serif",
                textShadow: "none",
              }}
            >
              <span>{BRAND_SHORT_NAME}</span>
            </span>
            <span
              className="mt-4 block text-[10px] uppercase tracking-[0.5em] text-[hsl(var(--gold-accent))] sm:text-xs"
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              Universo de Personagens
            </span>
          </h1>

          {publicReadOnly && (
            <p className="mx-auto mb-6 max-w-2xl text-sm leading-7 text-[hsl(0,0%,70%)] sm:text-base">
              Descubra universos, personagens e detalhes que inspiram esculturas
              colecionáveis. As imagens do catálogo são referências digitais
              para explorar.
            </p>
          )}

          <div className="mb-8 min-h-8">
            <p
              className="text-[9px] tracking-wider text-[hsl(0,0%,45%)] sm:text-[10px]"
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              <TypewriterText
                text={
                  publicReadOnly
                    ? "PERSONAGENS, ESCULTURAS E REFERÊNCIAS PARA COLECIONADORES."
                    : ">> PERSONAGENS, MODELOS E VARIAÇÕES SOB ENCOMENDA."
                }
                delay={800}
              />
            </p>
          </div>

          <div className="mb-12 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link
              to={PUBLIC_ROUTES.catalogHub}
              className="group inline-flex h-14 w-full max-w-[20rem] items-center justify-center gap-2 bg-[hsl(var(--gold-accent))] px-3 font-mono text-xs uppercase tracking-[0.08em] text-[hsl(0,0%,5%)] shadow-[0_0_30px_hsl(var(--gold-accent)/0.2)] transition-all hover:brightness-110 hover:shadow-[0_0_50px_hsl(var(--gold-accent)/0.4)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))] sm:w-auto sm:max-w-none sm:gap-3 sm:px-10 sm:text-sm sm:tracking-[0.15em]"
            >
              <Crosshair
                className="h-5 w-5 group-hover:animate-spin"
                style={{ animationDuration: "3s" }}
              />
              EXPLORAR ACERVO
              <ArrowRight
                className="h-5 w-5 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>

            <Link
              to={
                publicReadOnly
                  ? PUBLIC_ROUTES.about
                  : PUBLIC_ROUTES.catalogModels
              }
              className="inline-flex h-14 w-full max-w-[20rem] items-center justify-center gap-2 border border-[hsl(var(--gold-accent)/0.3)] px-3 font-mono text-xs uppercase tracking-[0.08em] text-[hsl(var(--gold-accent))] transition-all hover:border-[hsl(var(--gold-accent)/0.6)] hover:bg-[hsl(var(--gold-accent)/0.1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))] sm:w-auto sm:max-w-none sm:gap-3 sm:px-10 sm:text-sm sm:tracking-[0.15em]"
            >
              <Eye className="h-5 w-5" />
              {publicReadOnly ? "CONHEÇA O ESTÚDIO" : "VER CATÁLOGO"}
            </Link>
          </div>

          {catalogMediaOnHold ? (
            <div
              aria-label="Estado do catálogo"
              className="mx-auto grid max-w-3xl grid-cols-1 gap-3 border-t border-[hsl(var(--gold-accent)/0.18)] pt-6 text-left sm:grid-cols-3 sm:gap-6"
            >
              <div className="flex items-center gap-3">
                <Eye
                  size={18}
                  className="shrink-0 text-[hsl(var(--gold-accent))]"
                  aria-hidden="true"
                />
                <span className="text-xs leading-relaxed text-[hsl(0,0%,72%)]">
                  Catálogo para consulta
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Shield
                  size={18}
                  className="shrink-0 text-[hsl(var(--gold-accent))]"
                  aria-hidden="true"
                />
                <span className="text-xs leading-relaxed text-[hsl(0,0%,72%)]">
                  {hasApprovedRenders
                    ? "Referências em destaque"
                    : "Novidades do acervo"}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Mail
                  size={18}
                  className="shrink-0 text-[hsl(var(--gold-accent))]"
                  aria-hidden="true"
                />
                <span className="text-xs leading-relaxed text-[hsl(0,0%,72%)]">
                  Contato por e-mail
                </span>
              </div>
            </div>
          ) : (
            <div className="mx-auto grid max-w-3xl grid-cols-2 gap-5 sm:grid-cols-4 sm:gap-6">
              <StatCounter
                value={hasCatalogData ? "ATIVO" : "—"}
                label="Acervo"
                icon={Trophy}
              />
              <StatCounter
                value={featuredCount}
                label="Destaques"
                icon={Shield}
              />
              <StatCounter value="100%" label="Artesanal" icon={Zap} />
              <StatCounter
                value={publicReadOnly ? "Consulta" : "Sob Encomenda"}
                label="Atendimento"
                icon={Eye}
              />
            </div>
          )}
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[hsl(var(--gold-accent)/0.3)] to-transparent" />
      </section>

      {/* Do not render an empty "Recent models" showcase while no photographs are approved. */}
      {catalogMediaOnHold ? (
        hasApprovedRenders ? (
          <ApprovedHomeHighlights
            gateway={gateway}
            releases={homeApprovedRenders}
          />
        ) : (
          <section
            aria-labelledby="catalog-curation-heading"
            className="relative border-y border-[hsl(var(--gold-accent)/0.12)] bg-[hsl(0,0%,5%)] px-6 py-14 sm:py-20"
          >
            <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[hsl(var(--gold-accent))]">
                  O ACERVO TONART
                </p>
                <h2
                  id="catalog-curation-heading"
                  className="mt-4 max-w-xl text-3xl font-semibold uppercase leading-tight tracking-[0.035em] text-white sm:text-4xl"
                >
                  Conheça novas possibilidades
                </h2>
                <p className="mt-5 max-w-xl text-base leading-7 text-[hsl(0,0%,70%)]">
                  Explore inspirações do universo das esculturas e dos
                  personagens colecionáveis.
                </p>
                <p className="mt-4 max-w-xl text-sm leading-6 text-[hsl(0,0%,52%)]">
                  Novas referências serão publicadas em breve.
                </p>
              </div>
              <div className="border-l-2 border-[hsl(var(--gold-accent)/0.65)] bg-[hsl(0,0%,7%)] px-6 py-7 sm:px-8 sm:py-9">
                <div className="flex items-center gap-3">
                  <Shield
                    size={20}
                    className="shrink-0 text-[hsl(var(--gold-accent))]"
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-semibold uppercase tracking-[0.08em] text-[hsl(0,0%,92%)]">
                    Sobre as imagens
                  </h3>
                </div>
                <p className="mt-4 text-sm leading-7 text-[hsl(0,0%,70%)]">
                  As imagens digitais mostram referências. A aparência de uma
                  peça produzida pode variar conforme escala, materiais e
                  acabamento.
                </p>
                <Link
                  to={PUBLIC_ROUTES.contact}
                  className="mt-6 inline-flex min-h-11 items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[hsl(var(--gold-accent))] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]"
                >
                  Falar com o estúdio{" "}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        )
      ) : (
        <section className="relative px-4 py-10 sm:px-6 sm:py-14">
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <ArcadeSectionTitle>MODELOS RECENTES</ArcadeSectionTitle>
              <Link
                to={PUBLIC_ROUTES.catalogModels}
                className="inline-flex min-h-11 items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[hsl(var(--gold-accent))] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Catálogo completo{" "}
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
            {isCatalogMediaUnderReview() ? (
              <p className="mt-4 text-sm text-[hsl(0,0%,70%)]">
                Fotos em revisão para publicação. Apenas referências autorizadas
                são exibidas no catálogo.
              </p>
            ) : null}
            {hasCatalogError ? (
              <div
                role="alert"
                className="mt-5 border border-[hsl(0,0%,18%)] p-6 text-sm text-[hsl(0,0%,70%)]"
              >
                Não foi possível carregar as referências publicadas.
                {gateway && (
                  <button
                    type="button"
                    className="ml-3 border border-[hsl(var(--gold-accent))] px-3 py-2 text-[hsl(var(--gold-accent))]"
                    onClick={() => void modelsQuery.refetch()}
                  >
                    Tentar novamente
                  </button>
                )}
              </div>
            ) : isCatalogLoading ? (
              <p className="mt-5 p-6 text-sm" role="status">
                Carregando modelos publicados…
              </p>
            ) : models.length === 0 ? (
              <p className="mt-5 p-6 text-sm" role="status">
                Novas referências serão publicadas em breve.
              </p>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                {models.map((model) => {
                  const imageUrl =
                    gateway?.mediaUrl(model.coverStorageKey) ?? null;
                  const tagGroups = catalogTagGroupsFromPublicTags(
                    model.tags ?? [],
                    (tag) =>
                      navigate(
                        PUBLIC_ROUTES.catalogModels +
                          "?" +
                          catalogTagSearchParams(model, tag).toString(),
                      ),
                  );
                  return (
                    <CatalogModelCardShell key={model.id}>
                      <Link
                        to={catalogModelDetailsPath(model.slug)}
                        className="block"
                        aria-label={"Ver detalhes de " + model.name}
                      >
                        <div className="aspect-[4/5] overflow-hidden bg-[hsl(0,0%,8%)]">
                          <CanonicalCatalogImage
                            src={imageUrl}
                            alt={"Referência visual de " + model.name}
                            imageClassName="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
                          />
                        </div>
                        <div className="px-3 pt-4 pb-2 md:px-4">
                          <CatalogCardIdentity
                            name={catalogModelDisplayName(model)}
                          />
                        </div>
                      </Link>
                      <CatalogCardTagRow
                        label={"Filtros de " + model.name}
                        groups={tagGroups}
                      />
                    </CatalogModelCardShell>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {commercialMvpAvailable &&
        isTonartCoinsPubliclyVisible() &&
        isTonartPreorderEntryPubliclyVisible() && (
          <CollectorBenefits coinsAvailable={coinsAvailable} />
        )}

      {!catalogMediaOnHold ? (
        <ArcadeCTA
          badge="ACERVO TONART"
          title={landingCopy.ctaTitle}
          description={landingCopy.ctaDescription}
          primaryAction={{
            label: "EXPLORAR ACERVO",
            href: PUBLIC_ROUTES.catalogHub,
            icon: <Zap className="h-5 w-5" />,
          }}
          secondaryAction={{
            label: "FALE CONOSCO",
            href: PUBLIC_ROUTES.contact,
          }}
        />
      ) : null}
    </Page>
  );
}
