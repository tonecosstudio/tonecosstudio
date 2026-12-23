/** Shared catalog shell: no Supabase, auth, quoting or commercial imports. */
import { Suspense, lazy, useLayoutEffect, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ArcadeFrame } from "@/components/layouts/ArcadeFrame";
import { ArcadeNavView } from "@/components/arcade/ArcadeNavView";
import { ArcadeFooterView } from "@/components/arcade/ArcadeFooterView";
import { CatalogBrowsingProvider } from "@/services/catalog/catalog-browsing-context";
import {
  isNovaHomeRoute,
  PUBLIC_ROUTES,
  TONECOS_COMMERCIAL_ROUTES,
} from "@/config/routes";
import PublicCatalogContact from "@/pages/PublicCatalogContact";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";

const Home = lazy(() => import("@/pages/LandingPage"));
const HomeRank = lazy(() => import("@/pages/HomeRank"));
const RankCollections = lazy(() => import("@/pages/home-rank/RankCollectionsPage"));
const RankHow = lazy(() => import("@/pages/home-rank/RankHowPage"));
const RankNotFound = lazy(() => import("@/pages/home-rank/RankNotFoundPage"));
const RankCatalog = lazy(() => import("@/pages/home-rank/RankCatalogPage"));
const RankCharacter = lazy(
  () => import("@/pages/home-rank/RankCharacterPage"),
);
const RankModel = lazy(() => import("@/pages/home-rank/RankModelPage"));
const RankCollection = lazy(() => import("@/pages/home-rank/RankCollectionPage"));
const RankWishes = lazy(() => import("@/pages/home-rank/RankWishesPage"));
const RankContact = lazy(() => import("@/pages/home-rank/RankContactPage"));
const RankLegal = lazy(() => import("@/pages/home-rank/RankLegalPage"));
const NovaHome = lazy(() => import("@/pages/NovaHome"));
const NovaHomeAccount = lazy(() => import("@/pages/NovaHomeAccount"));
const Universe = lazy(() => import("@/pages/CatalogArcade"));
const Models = lazy(() => import("@/pages/CatalogModelsArcade"));
const CharacterModels = lazy(
  () => import("@/pages/CatalogCharacterModelsArcade"),
);
const Details = lazy(() => import("@/pages/catalog/CanonicalModelDetails"));
const About = lazy(() => import("@/pages/AboutArcade"));
const Privacy = lazy(() =>
  import("@/pages/PrivacyArcadeView").then((m) => ({
    default: m.PrivacyArcadeView,
  })),
);
const Terms = lazy(() =>
  import("@/pages/TermsArcadeView").then((m) => ({
    default: m.TermsArcadeView,
  })),
);
const HistoricalCharacter = lazy(
  () => import("@/pages/CatalogCharacterArcade"),
);

const queryClient = new QueryClient();

function PublicRouteScrollReset() {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    if (navigationType === "POP" || hash) return;
    window.scrollTo(0, 0);
  }, [pathname, hash, navigationType]);

  return null;
}

function CatalogEntryRedirect() {
  const location = useLocation();
  return (
    <Navigate to={PUBLIC_ROUTES.catalogModels + location.search} replace />
  );
}

function NotFound() {
  return (
    <section
      aria-labelledby="public-not-found-title"
      className="mx-auto flex min-h-[50vh] w-full max-w-4xl flex-col items-center justify-center gap-4 px-4 py-12 text-center sm:px-6 sm:py-16"
    >
      <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-[hsl(var(--gold-accent))]">
        ERRO 404
      </span>
      <h1
        id="public-not-found-title"
        className="text-2xl font-bold leading-tight text-[hsl(var(--gold-accent))] sm:text-3xl"
      >
        Página não encontrada
      </h1>
      <p className="max-w-prose text-sm leading-relaxed text-[hsl(0,0%,65%)]">
        Esta página não faz parte do catálogo público.
      </p>
      <Link
        className="inline-flex min-h-11 items-center justify-center border border-[hsl(var(--gold-accent))] px-5 py-3 font-mono text-xs uppercase tracking-[0.12em] text-[hsl(var(--gold-accent))] transition-colors hover:bg-[hsl(var(--gold-accent)/0.08)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--gold-accent))]"
        to={PUBLIC_ROUTES.catalogModels}
      >
        Ver modelos
      </Link>
    </section>
  );
}

/**
 * Chrome do shell do catálogo: nas rotas da Nova Home (/, /minha-conta e
 * os legados /nova-home*) a página usa o chrome do concept — o shell não
 * renderiza a navegação/rodapé global ali. No app comercial, a navegação
 * própria (TonecosCommercialNav) é mantida como antes: o chrome do concept
 * só vale para a entrada pública do catálogo.
 */
function CatalogMvpNav({ navigation }: { navigation?: ReactNode }) {
  const { pathname } = useLocation();
  const isCommercial = import.meta.env.VITE_TONECOS_COMMERCIAL_MVP === "true";
  if (!isCommercial && isNovaHomeRoute(pathname)) return null;
  return navigation ?? <ArcadeNavView />;
}

function CatalogMvpFooter() {
  const { pathname } = useLocation();
  const isCommercial = import.meta.env.VITE_TONECOS_COMMERCIAL_MVP === "true";
  if (!isCommercial && isNovaHomeRoute(pathname)) return null;
  return <ArcadeFooterView />;
}

export function CatalogMvpShell({
  navigation,
  extraRoutes,
  renderCatalogMedia = (page) => page,
}: {
  navigation?: ReactNode;
  extraRoutes?: ReactNode;
  renderCatalogMedia?: (page: ReactNode) => ReactNode;
}) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="dark" storageKey="tonecos-catalog-theme">
        <BrowserRouter>
          <Toaster />
          <Sonner />
          <PublicRouteScrollReset />
          <CatalogBrowsingProvider>
            <ArcadeFrame
              nav={<CatalogMvpNav navigation={navigation} />}
              footer={<CatalogMvpFooter />}
            >
              <Suspense
                fallback={
                  <div role="status" className="min-h-[50vh] p-12 text-center">
                    Carregando catálogo...
                  </div>
                }
              >
                <Routes>
                  <Route
                    path={PUBLIC_ROUTES.home}
                    element={
                      import.meta.env.VITE_TONECOS_COMMERCIAL_MVP === "true" ? (
                        <Home />
                      ) : import.meta.env.VITE_PUBLIC_CATALOG_MVP === "true" &&
                        import.meta.env.VITE_CATALOG_GALLERY_HOME === "true" ? (
                        <Navigate to={PUBLIC_ROUTES.catalogModels} replace />
                      ) : (
                        <NovaHome />
                      )
                    }
                  />
                  <Route path={PUBLIC_ROUTES.landing} element={<Home />} />
                  <Route
                    path={PUBLIC_ROUTES.homeRank}
                    element={<HomeRank />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.homeRankContact}
                    element={<RankContact />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.homeRankTerms}
                    element={<RankLegal key="terms" kind="terms" />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.homeRankPrivacy}
                    element={<RankLegal key="privacy" kind="privacy" />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.homeRankCollections}
                    element={<RankCollections />}
                  />
                  <Route path={PUBLIC_ROUTES.homeRankHow} element={<RankHow />} />
                  <Route
                    path={PUBLIC_ROUTES.homeRankCollection}
                    element={<RankCollection />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.homeRankWishes}
                    element={<RankWishes />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.homeRankCatalog}
                    element={<RankCatalog />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.homeRankCharacter}
                    element={<RankCharacter />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.homeRankModel}
                    element={<RankModel />}
                  />
                  {import.meta.env.VITE_TONECOS_COMMERCIAL_MVP !== "true" && (
                    <Route
                      path={PUBLIC_ROUTES.novaHome}
                      element={<Navigate to={PUBLIC_ROUTES.home} replace />}
                    />
                  )}
                  {import.meta.env.VITE_TONECOS_COMMERCIAL_MVP !== "true" && (
                    <Route
                      path={PUBLIC_ROUTES.account}
                      element={<NovaHomeAccount />}
                    />
                  )}
                  {import.meta.env.VITE_TONECOS_COMMERCIAL_MVP !== "true" && (
                    <Route
                      path={PUBLIC_ROUTES.novaHomeAccount}
                      element={<Navigate to={PUBLIC_ROUTES.account} replace />}
                    />
                  )}
                  <Route
                    path={PUBLIC_ROUTES.catalogHub}
                    element={<CatalogEntryRedirect />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.catalogHistorical}
                    element={<CatalogEntryRedirect />}
                  />
                  <Route path={PUBLIC_ROUTES.catalog} element={<Universe />} />
                  <Route
                    path={PUBLIC_ROUTES.catalogUniverseTheme}
                    element={<Universe />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.catalogUniverseFranchise}
                    element={<Universe />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.catalogUniverseCharacter}
                    element={<Universe />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.catalogCharacter}
                    element={<HistoricalCharacter />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.catalogModels}
                    element={<Models />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.catalogCharacterModels}
                    element={<CharacterModels />}
                  />
                  <Route
                    path={PUBLIC_ROUTES.catalogDetails}
                    element={renderCatalogMedia(<Details />)}
                  />
                  <Route path={PUBLIC_ROUTES.about} element={<About />} />
                  <Route
                    path={PUBLIC_ROUTES.contact}
                    element={<PublicCatalogContact />}
                  />
                  {import.meta.env.VITE_TONECOS_COMMERCIAL_MVP === "true" && (
                    <Route
                      path={PUBLIC_ROUTES.quotePortal}
                      element={
                        <Navigate
                          to={TONECOS_COMMERCIAL_ROUTES.login}
                          replace
                        />
                      }
                    />
                  )}
                  <Route path={PUBLIC_ROUTES.privacy} element={<Privacy />} />
                  <Route path={PUBLIC_ROUTES.terms} element={<Terms />} />
                  {extraRoutes}
                  <Route path={`${PUBLIC_ROUTES.homeRank}/*`} element={<RankNotFound />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </ArcadeFrame>
          </CatalogBrowsingProvider>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
