/** Entrada da loja: páginas abertas, conta, compra e administração. */
import { lazy, useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, Route, useLocation } from "react-router-dom";
import { CatalogMvpShell } from "@/CatalogMvpShell";
import {
  ADMIN_ROUTES,
  PUBLIC_SUBSCRIPTIONS_ENABLED,
  PUBLIC_ROUTES,
  TONECOS_COMMERCIAL_ROUTES,
} from "@/config/routes";
import { isDeskExample } from "@/services/admin/desk/example-mode";
import { hasTonecosAdminAccess } from "@/services/auth/tonecos-admin-access";
import { getTonecosCurrentUser } from "@/services/customer/tonecos-account-service";
import {
  CommercialPage,
  secondaryClass,
} from "@/pages/commercial/CommercialPage";
import { assertTonecosCommercialEnabled } from "@/config/tonecos-commercial-authority";
import { startLandingRecentPrefetch } from "@/services/catalog/prefetch-landing-recent";
import { startCatalogModelsPrefetch } from "@/services/catalog/prefetch-catalog-models";
import {
  LOCAL_SUPABASE_FALLBACK,
  PREVIEW_READ_ONLY,
} from "@/config/supabase-environment";
import TonecosCommercialNav from "@/pages/commercial/TonecosCommercialNav";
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

const AdminQuotes = lazy(
  () => import("@/pages/commercial/TonecosAdminQuotesPage"),
);
const AdminHome = lazy(() => import("@/pages/commercial/TonecosAdminHomePage"));
const AdminCoins = lazy(
  () => import("@/pages/commercial/TonecosAdminCoinsPage"),
);
const AdminSubscriptionPayments = lazy(
  () => import("@/pages/commercial/TonecosAdminSubscriptionPaymentsPage"),
);
const AdminPaymentHub = lazy(
  () => import("@/pages/admin/payments/AdminPaymentHub"),
);
const RankAccess = lazy(() => import("@/pages/home-rank/RankAccessPage"));
const RankAdminGate = lazy(() => import("@/pages/home-rank/RankAdminGate"));
const AdminDesk = lazy(() => import("@/pages/home-rank/AdminDeskPage"));
const RankAccount = lazy(() => import("@/pages/home-rank/RankAccountPage"));
const RankQuote = lazy(() => import("@/pages/home-rank/RankQuotePage"));
const RankRecovery = lazy(() => import("@/pages/home-rank/RankRecoveryPage"));
const RankPieces = lazy(() => import("@/pages/home-rank/RankPiecesPage"));
const RankSubscribe = lazy(() => import("@/pages/home-rank/RankSubscribePage"));
const AdminCollectors = lazy(
  () => import("@/pages/home-rank/AdminCollectorsPage"),
);
const SubscriptionUnavailable = lazy(
  () => import("@/pages/commercial/TonecosSubscriptionUnavailable"),
);

/** Central UI gate; the database remains the only authority for admin operations. */
function AdminAccessGate({
  children,
  example = false,
}: {
  children: ReactNode;
  /** A página tem dados de exemplo e pode abrir no ambiente local sem conta. */
  example?: boolean;
}) {
  const location = useLocation();
  const [status, setStatus] = useState<
    "checking" | "guest" | "allowed" | "denied" | "error"
  >("checking");
  const local = example && isDeskExample();

  useEffect(() => {
    if (local) return;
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
  }, [local]);

  if (local) return <>{children}</>;
  if (example && status !== "guest" && status !== "allowed") {
    return <RankAdminGate status={status} />;
  }
  if (status === "checking") {
    return (
      <CommercialPage
        title="Administração"
        intro="Verificando as permissões da conta..."
      >
        <p role="status">Verificando acesso administrativo...</p>
      </CommercialPage>
    );
  }
  if (status === "guest") {
    return (
      <Navigate
        to={`${PUBLIC_ROUTES.homeRankAccess}?depois=${encodeURIComponent(location.pathname + location.search)}`}
        replace
      />
    );
  }
  if (status === "allowed") return <>{children}</>;
  return (
    <CommercialPage
      title="Acesso administrativo"
      intro={
        status === "denied"
          ? "Sua conta não possui autorização administrativa ativa."
          : "Não foi possível validar a autorização neste momento."
      }
    >
      <Link className={secondaryClass} to={PUBLIC_ROUTES.homeRankContact}>
        Falar com a TONART
      </Link>
    </CommercialPage>
  );
}

const commercialRoutes: ReactNode = (
  <>
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.adminHome}
      element={
        <AdminAccessGate>
          <AdminHome />
        </AdminAccessGate>
      }
    />
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.adminSubscriptions}
      element={
        <AdminAccessGate>
          {PUBLIC_SUBSCRIPTIONS_ENABLED ? (
            <AdminSubscriptionPayments />
          ) : (
            <SubscriptionUnavailable audience="admin" />
          )}
        </AdminAccessGate>
      }
    />
    {[
      ADMIN_ROUTES.payments,
      ADMIN_ROUTES.paymentMethods,
      ADMIN_ROUTES.paymentKeys,
      ADMIN_ROUTES.paymentCalculator,
      ADMIN_ROUTES.preorders,
      ADMIN_ROUTES.paymentDetails,
    ].map((path) => (
      <Route
        key={path}
        path={path}
        element={
          <AdminAccessGate>
            {PUBLIC_SUBSCRIPTIONS_ENABLED ? (
              <AdminPaymentHub />
            ) : (
              <SubscriptionUnavailable audience="admin" />
            )}
          </AdminAccessGate>
        }
      />
    ))}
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
      PUBLIC_ROUTES.homeRankAdminCollection,
    ].map((path) => (
      <Route
        key={path}
        path={path}
        element={
          <AdminAccessGate example>
            <AdminDesk />
          </AdminAccessGate>
        }
      />
    ))}
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.adminCollectors}
      element={
        <AdminAccessGate example>
          <AdminCollectors />
        </AdminAccessGate>
      }
    />
    {/* Existing original backoffice paths share one guarded commercial workspace. */}
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.adminHome + "/*"}
      element={
        <AdminAccessGate>
          <AdminHome />
        </AdminAccessGate>
      }
    />
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.adminQuotes}
      element={
        <AdminAccessGate>
          <AdminQuotes />
        </AdminAccessGate>
      }
    />
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.adminCoins}
      element={
        <AdminAccessGate>
          <AdminCoins />
        </AdminAccessGate>
      }
    />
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
  return (
    <CatalogMvpShell
      navigation={<TonecosCommercialNav />}
      extraRoutes={commercialRoutes}
    />
  );
}
