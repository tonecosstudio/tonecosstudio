/** Loja completa. Reativa as contas originais sem importar o provedor antigo. */
import { lazy, useEffect, useState, type ReactNode } from "react";
import { Navigate, Route, useLocation } from "react-router-dom";
import { CatalogMvpShell } from "@/CatalogMvpShell";
import { PUBLIC_ROUTES } from "@/config/routes";
import { isDeskExample } from "@/services/admin/desk/example-mode";
import { hasTonecosAdminAccess } from "@/services/auth/tonecos-admin-access";
import { getTonecosCurrentUser } from "@/services/customer/tonecos-account-service";
import {
  LOCAL_SUPABASE_FALLBACK,
  PREVIEW_READ_ONLY,
} from "@/config/supabase-environment";
import { assertTonecosCommercialEnabled } from "@/config/tonecos-commercial-authority";
import { startLandingRecentPrefetch } from "@/services/catalog/prefetch-landing-recent";
import { startCatalogModelsPrefetch } from "@/services/catalog/prefetch-catalog-models";
import { rankAccountsOpen } from "@/components/home-rank/access";

// Perf (medido em 21 e 22/12/2026): as leituras da home e da primeira página
// do catálogo só começavam depois de baixar este módulo e o da página, e a
// primeira capa passava de 10s no 4G lento. Quem entra por um desses
// endereços já dispara a mesma leitura aqui; a página aproveita a promessa em
// andamento e, sem ela, faz a própria consulta. Com filtro na URL, não vale.
if (typeof window !== "undefined") {
  const { pathname, search } = window.location;
  if (pathname === PUBLIC_ROUTES.homeRank)
    startLandingRecentPrefetch({ covers: 0 });
  if (pathname === PUBLIC_ROUTES.homeRankCatalog && search === "")
    startCatalogModelsPrefetch({ header: false });
}

const RankAccess = lazy(() => import("@/pages/home-rank/RankAccessPage"));
const RankAdminGate = lazy(() => import("@/pages/home-rank/RankAdminGate"));
const AdminDesk = lazy(() => import("@/pages/home-rank/AdminDeskPage"));
const RankAccount = lazy(() => import("@/pages/home-rank/RankAccountPage"));
const RankQuote = lazy(() => import("@/pages/home-rank/RankQuotePage"));
const RankRecovery = lazy(() => import("@/pages/home-rank/RankRecoveryPage"));
const RankPieces = lazy(() => import("@/pages/home-rank/RankPiecesPage"));
const RankSubscribe = lazy(() => import("@/pages/home-rank/RankSubscribePage"));
/** Central UI gate; the database remains the only authority for admin operations. */
function AdminAccessGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [status, setStatus] = useState<
    "checking" | "guest" | "allowed" | "denied" | "error"
  >("checking");
  // No ambiente local, sem conta, o painel abre com dados de exemplo.
  const example = isDeskExample();

  useEffect(() => {
    if (example) return;
    let mounted = true;
    void (async () => {
      try {
        const current = await getTonecosCurrentUser();
        if (!current) {
          if (mounted) setStatus("guest");
          return;
        }
        const allowed = await hasTonecosAdminAccess();
        if (mounted) setStatus(allowed ? "allowed" : "denied");
      } catch {
        if (mounted) setStatus("error");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [example]);

  if (example || status === "allowed") return <>{children}</>;
  if (status !== "guest") return <RankAdminGate status={status} />;
  return (
    <Navigate
      to={`${PUBLIC_ROUTES.homeRankAccess}?modo=entrar&depois=${encodeURIComponent(location.pathname + location.search)}`}
      replace
    />
  );
}

const commercialRoutes: ReactNode = (
  <>
    {/* Sem conta aberta, o orçamento novo cai no pedido por e-mail. */}
    <Route path={PUBLIC_ROUTES.homeRankQuote} element={<RankQuote />} />
    {/* A equipe entra por aqui mesmo antes de as contas abrirem ao público. */}
    <Route path={PUBLIC_ROUTES.homeRankAccess} element={<RankAccess />} />
    <Route path={PUBLIC_ROUTES.homeRankRecovery} element={<RankRecovery />} />
    {/* Área do cliente: portão de lançamento em tonart-launch-visibility. */}
    {(
      [
        [PUBLIC_ROUTES.homeRankAccount, <RankAccount />],
        [PUBLIC_ROUTES.homeRankAccountSection, <RankAccount />],
        [PUBLIC_ROUTES.homeRankOrder, <RankAccount />],
        [PUBLIC_ROUTES.homeRankPieces, <RankPieces />],
        [PUBLIC_ROUTES.homeRankSubscribe, <RankSubscribe />],
      ] as const
    ).map(([path, page]) => (
      <Route
        key={path}
        path={path}
        element={
          rankAccountsOpen() ? (
            page
          ) : (
            <Navigate to={PUBLIC_ROUTES.homeRank} replace />
          )
        }
      />
    ))}
    {[
      PUBLIC_ROUTES.homeRankAdmin,
      PUBLIC_ROUTES.homeRankAdminSection,
      PUBLIC_ROUTES.homeRankAdminOrder,
      PUBLIC_ROUTES.homeRankAdminCustomer,
      PUBLIC_ROUTES.homeRankAdminCollection,
      PUBLIC_ROUTES.homeRankAdminTool,
    ].map((path) => (
      <Route
        key={path}
        path={path}
        element={
          <AdminAccessGate>
            <AdminDesk />
          </AdminAccessGate>
        }
      />
    ))}
  </>
);

export default function TonecosCommercialApp() {
  if (
    import.meta.env.VITE_TONECOS_COMMERCIAL_MVP !== "true" ||
    import.meta.env.VITE_PUBLIC_CATALOG_MVP === "true" ||
    (PREVIEW_READ_ONLY && !LOCAL_SUPABASE_FALLBACK)
  ) {
    throw new Error("tonecos_commercial_mvp_disabled");
  }
  assertTonecosCommercialEnabled();
  return <CatalogMvpShell extraRoutes={commercialRoutes} />;
}
