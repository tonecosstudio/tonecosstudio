/** Casca da loja: provedores, páginas abertas e destino dos endereços antigos. */
import { Suspense, lazy, useLayoutEffect, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { RankRedirect } from "@/components/home-rank/RankRedirect";
import { ArcadeFrame } from "@/components/layouts/ArcadeFrame";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { LEGACY_REDIRECTS } from "@/config/rank-routes";
import { PUBLIC_ROUTES } from "@/config/routes";
import { CatalogBrowsingProvider } from "@/services/catalog/catalog-browsing-context";

const HomeRank = lazy(() => import("@/pages/HomeRank"));
const RankCollections = lazy(
  () => import("@/pages/home-rank/RankCollectionsPage"),
);
const RankHow = lazy(() => import("@/pages/home-rank/RankHowPage"));
const RankNotFound = lazy(() => import("@/pages/home-rank/RankNotFoundPage"));
const RankCatalog = lazy(() => import("@/pages/home-rank/RankCatalogPage"));
const RankCharacter = lazy(() => import("@/pages/home-rank/RankCharacterPage"));
const RankModel = lazy(() => import("@/pages/home-rank/RankModelPage"));
const RankCollection = lazy(
  () => import("@/pages/home-rank/RankCollectionPage"),
);
const RankWishes = lazy(() => import("@/pages/home-rank/RankWishesPage"));
const RankContact = lazy(() => import("@/pages/home-rank/RankContactPage"));
const RankLegal = lazy(() => import("@/pages/home-rank/RankLegalPage"));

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

/** Páginas abertas a qualquer visitante. */
const rankPages: ReactNode = (
  <>
    <Route path={PUBLIC_ROUTES.homeRank} element={<HomeRank />} />
    <Route path={PUBLIC_ROUTES.homeRankContact} element={<RankContact />} />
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
    <Route path={PUBLIC_ROUTES.homeRankWishes} element={<RankWishes />} />
    {[
      PUBLIC_ROUTES.homeRankCatalog,
      PUBLIC_ROUTES.homeRankCategory,
      PUBLIC_ROUTES.homeRankFranchise,
    ].map((path) => (
      <Route key={path} path={path} element={<RankCatalog />} />
    ))}
    <Route path={PUBLIC_ROUTES.homeRankCharacter} element={<RankCharacter />} />
    <Route path={PUBLIC_ROUTES.homeRankModel} element={<RankModel />} />
  </>
);

/** Cada endereço que já existiu leva à página que ficou no lugar dele. */
const previousAddresses: ReactNode = [
  "/home-rank/*",
  ...LEGACY_REDIRECTS.map(([pattern]) => pattern),
].map((path) => <Route key={path} path={path} element={<RankRedirect />} />);

export function CatalogMvpShell({
  navigation,
  extraRoutes,
}: {
  /** Topo das ferramentas em `/admin`; as páginas da loja têm o próprio. */
  navigation?: ReactNode;
  extraRoutes?: ReactNode;
}) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="dark" storageKey="tonecos-catalog-theme">
        <BrowserRouter>
          <Toaster />
          <Sonner />
          <PublicRouteScrollReset />
          <CatalogBrowsingProvider>
            <ArcadeFrame nav={navigation}>
              <Suspense
                fallback={
                  <div role="status" className="min-h-[50vh] p-12 text-center">
                    Carregando...
                  </div>
                }
              >
                <Routes>
                  {rankPages}
                  {previousAddresses}
                  {extraRoutes}
                  <Route path="*" element={<RankNotFound />} />
                </Routes>
              </Suspense>
            </ArcadeFrame>
          </CatalogBrowsingProvider>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
