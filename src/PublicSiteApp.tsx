import { Suspense, lazy, type PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { ArcadeFrame } from "@/components/layouts/ArcadeFrame";
import { ArcadeNavView } from "@/components/arcade/ArcadeNavView";
import { ArcadeFooterView } from "@/components/arcade/ArcadeFooterView";
import { CatalogBrowsingProvider } from "@/services/catalog/catalog-browsing-context";
import { isNovaHomeRoute, PUBLIC_ROUTES } from "@/config/routes";

const LandingPage = lazy(() => import("./pages/LandingPage"));
const NovaHome = lazy(() => import("./pages/NovaHome"));
const NovaHomeAccount = lazy(() => import("./pages/NovaHomeAccount"));
const CatalogArcade = lazy(() => import("./pages/CatalogArcade"));
const CatalogModelsArcade = lazy(() => import("./pages/CatalogModelsArcade"));
const CatalogCharacterArcade = lazy(
  () => import("./pages/CatalogCharacterArcade"),
);
const TelegramCatalog = lazy(() => import("./TelegramStudioCatalog"));
const ModelDetails = lazy(() => import("./pages/catalog/ModelDetailsRoute"));
const AboutArcade = lazy(() => import("./pages/AboutArcade"));
const PublicCatalogContact = lazy(() => import("./pages/PublicCatalogContact"));
const TermsArcadeView = lazy(() =>
  import("./pages/TermsArcadeView").then((module) => ({
    default: module.TermsArcadeView,
  })),
);
const PrivacyArcadeView = lazy(() =>
  import("./pages/PrivacyArcadeView").then((module) => ({
    default: module.PrivacyArcadeView,
  })),
);
const NotFoundArcade = lazy(() => import("./pages/NotFoundArcade"));

const publicSiteQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

/** Fail closed: the public main site is read-only and excludes commercial App. */
export function isPublicSiteMvpConfigurationSafe(): boolean {
  return (
    import.meta.env.VITE_TONART_PUBLIC_SITE_MVP === "true" &&
    import.meta.env.VITE_PUBLIC_CATALOG_MVP === "true" &&
    import.meta.env.VITE_PREVIEW_READ_ONLY === "true" &&
    import.meta.env.VITE_TONECOS_COMMERCIAL_MVP !== "true" &&
    import.meta.env.VITE_CATALOG_QUOTES_ENABLED !== "true" &&
    import.meta.env.VITE_TONECOS_COINS_ENABLED !== "true" &&
    import.meta.env.VITE_TONECOS_SUBSCRIPTIONS_ENABLED !== "true"
  );
}

function PageLoader() {
  return (
    <div
      className="flex min-h-[60vh] items-center justify-center bg-black text-white"
      role="status"
      aria-label="Carregando página"
    >
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-[hsl(var(--gold-accent))] border-t-transparent" />
    </div>
  );
}

/**
 * Public main-site entry. It reuses the canonical read-only pages but never
 * imports App.tsx, auth controllers, quote workflows, or admin routes.
 * PublicCatalogApp remains the separate catalog-subdomain entry.
 */
/**
 * Chrome do site público: nas rotas da Nova Home (/, /minha-conta e os
 * legados /nova-home*) a página usa o chrome do concept
 * (NovaHomeHeader/NovaHomeFooter, renderizados pela própria página)
 * e NÃO a navegação/rodapé global do catálogo — ver NovaHomeHeader. Nas
 * demais rotas, o chrome global continua igual.
 */
function PublicSiteChrome({ children }: PropsWithChildren) {
  const location = useLocation();
  const isNovaHome = isNovaHomeRoute(location.pathname);
  return (
    <ArcadeFrame
      nav={isNovaHome ? null : <ArcadeNavView />}
      footer={isNovaHome ? null : <ArcadeFooterView />}
    >
      {children}
    </ArcadeFrame>
  );
}

function CatalogEntryRedirect() {
  const location = useLocation();
  return (
    <Navigate to={PUBLIC_ROUTES.catalogModels + location.search} replace />
  );
}

export default function PublicSiteApp() {
  if (!isPublicSiteMvpConfigurationSafe()) {
    throw new Error("Site público exige build TONART somente leitura.");
  }

  return (
    <>
      <Toaster />
      <Sonner />
      <QueryClientProvider client={publicSiteQueryClient}>
        <TooltipProvider>
          <BrowserRouter>
            <CatalogBrowsingProvider>
              <PublicSiteChrome>
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path={PUBLIC_ROUTES.home} element={<NovaHome />} />
                    <Route
                      path={PUBLIC_ROUTES.landing}
                      element={<LandingPage />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.novaHome}
                      element={<Navigate to={PUBLIC_ROUTES.home} replace />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.account}
                      element={<NovaHomeAccount />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.novaHomeAccount}
                      element={<Navigate to={PUBLIC_ROUTES.account} replace />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogHub}
                      element={<CatalogEntryRedirect />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogHistorical}
                      element={<CatalogEntryRedirect />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogReview}
                      element={<TelegramCatalog embedded />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogReviewStudios}
                      element={<TelegramCatalog embedded />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogUnidentified}
                      element={<TelegramCatalog key="unidentified" embedded />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogUnidentifiedStudios}
                      element={<TelegramCatalog key="unidentified" embedded />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalog}
                      element={<CatalogArcade />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogUniverseTheme}
                      element={<CatalogArcade />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogUniverseFranchise}
                      element={<CatalogArcade />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogUniverseCharacter}
                      element={<CatalogArcade />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogModels}
                      element={<CatalogModelsArcade />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogCharacter}
                      element={<CatalogCharacterArcade />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.catalogDetails}
                      element={<ModelDetails />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.about}
                      element={<AboutArcade />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.contact}
                      element={<PublicCatalogContact />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.terms}
                      element={<TermsArcadeView />}
                    />
                    <Route
                      path={PUBLIC_ROUTES.privacy}
                      element={<PrivacyArcadeView />}
                    />
                    <Route path="*" element={<NotFoundArcade />} />
                  </Routes>
                </Suspense>
              </PublicSiteChrome>
            </CatalogBrowsingProvider>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </>
  );
}
