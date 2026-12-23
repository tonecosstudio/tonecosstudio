/** Opt-in Tonecos commercial MVP. No public Pages preview enables this entry. */
import { lazy, useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, Route, useLocation } from "react-router-dom";
import { CatalogMvpShell } from "@/CatalogMvpShell";
import {
  ADMIN_ROUTES,
  AUTH_ROUTES,
  PUBLIC_SUBSCRIPTIONS_ENABLED,
  PUBLIC_ROUTES,
  TONECOS_COMMERCIAL_ROUTES,
  loginReturnToPath,
} from "@/config/routes";
import { isDeskExample } from "@/services/admin/desk/example-mode";
import { hasTonecosAdminAccess } from "@/services/auth/tonecos-admin-access";
import { getTonecosCurrentUser } from "@/services/customer/tonecos-account-service";
import {
  CommercialPage,
  secondaryClass,
} from "@/pages/commercial/CommercialPage";
import { RANK_SITE_LIVE } from "@/config/rank-routes";
import { assertTonecosCommercialEnabled } from "@/config/tonecos-commercial-authority";
import { startLandingRecentPrefetch } from "@/services/catalog/prefetch-landing-recent";
import { startCatalogModelsPrefetch } from "@/services/catalog/prefetch-catalog-models";
import {
  LOCAL_SUPABASE_FALLBACK,
  PREVIEW_READ_ONLY,
} from "@/config/supabase-environment";
import TonecosCommercialNav from "@/pages/commercial/TonecosCommercialNav";
import { rankAccountsOpen } from "@/components/home-rank/access";
import { PromotionSelectionProvider } from "@/components/catalog/PromotionSelectionProvider";
import {
  isTonartCoinsPubliclyVisible,
  isTonartCustomerAccountsPubliclyVisible,
} from "@/config/tonart-launch-visibility";

// Perf (measured 2026-12-21): the home showcase read
// (public_catalog_recent) used to start only after this chunk AND the
// LandingPage chunk had downloaded and rendered — the tail of a serial
// chain that pushed the first cover (the home LCP) past 10s on Slow 4G.
// When the commercial app is entered on the home route, start that exact
// read now, while the page chunks are still loading; LandingPage consumes
// the in-flight promise via takeLandingRecentPrefetch and falls back to
// its own fetch whenever the prefetch is absent, stale or already taken.
if (
  typeof window !== "undefined" &&
  window.location.pathname === PUBLIC_ROUTES.home
) {
  startLandingRecentPrefetch(RANK_SITE_LIVE ? { covers: 0 } : undefined);
}

// Same treatment for /modelos, the other measured LCP failure
// (17.22s against a 4.5s bar on 2026-12-22): its grouped first-page
// read used to start only after this chunk AND the page chunk had
// downloaded and the page had mounted. Entered on the bare route —
// no query string, the only scope the prefetch can stand in for —
// start that exact read (and, when it lands, its first covers) now.
// Filtered or paged entries keep the page's own read, unchanged.
if (
  typeof window !== "undefined" &&
  window.location.pathname === PUBLIC_ROUTES.catalogModels &&
  window.location.search === ""
) {
  startCatalogModelsPrefetch({ header: !RANK_SITE_LIVE });
}

const Account = lazy(() => import("@/pages/commercial/TonecosAccountPage"));
const NovaHomeAccount = lazy(() => import("@/pages/NovaHomeAccount"));
const CustomerAccountComingSoon = lazy(
  () => import("@/pages/commercial/TonecosCustomerAccountComingSoonPage"),
);
const CUSTOMER_ACCOUNTS_VISIBLE = isTonartCustomerAccountsPubliclyVisible();
const Recovery = lazy(
  () => import("@/pages/commercial/TonecosPasswordRecoveryPage"),
);
const Request = lazy(
  () => import("@/pages/commercial/TonecosQuoteRequestPage"),
);
const Quotes = lazy(() => import("@/pages/commercial/TonecosMyQuotesPage"));
const AdminQuotes = lazy(
  () => import("@/pages/commercial/TonecosAdminQuotesPage"),
);
const AdminHome = lazy(() => import("@/pages/commercial/TonecosAdminHomePage"));
const CustomerSections = lazy(
  () => import("@/pages/commercial/TonecosCustomerSections"),
);
const Coins = lazy(() => import("@/pages/commercial/TonecosCoinsPage"));
const AdminCoins = lazy(
  () => import("@/pages/commercial/TonecosAdminCoinsPage"),
);
const PaymentDetails = lazy(
  () => import("@/pages/commercial/TonecosPaymentDetailsPage"),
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
const RankRecovery = lazy(
  () => import("@/pages/home-rank/RankRecoveryPage"),
);
const RankPieces = lazy(() => import("@/pages/home-rank/RankPiecesPage"));
const RankSubscribe = lazy(() => import("@/pages/home-rank/RankSubscribePage"));
const AdminCollectors = lazy(
  () => import("@/pages/home-rank/AdminCollectorsPage"),
);
const SubscribeCollection = lazy(() => import("@/pages/SubscribeCollection"));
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
        to={
          example
            ? `${PUBLIC_ROUTES.homeRankAccess}?depois=${encodeURIComponent(location.pathname + location.search)}`
            : loginReturnToPath(location.pathname + location.search)
        }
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
      <Link className={secondaryClass} to={PUBLIC_ROUTES.contact}>
        Falar com a TONART
      </Link>
    </CommercialPage>
  );
}

/** Conta e compra no visual anterior; a troca as substitui pelas da nova identidade. */
const previousCustomerRoutes: ReactNode = (
  <>
    {/* Keep direct sign-in available for existing administrators; public sign-up is separately disabled. */}
    <Route path={TONECOS_COMMERCIAL_ROUTES.login} element={<Account />} />
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.account}
      element={
        CUSTOMER_ACCOUNTS_VISIBLE ? <Account /> : <CustomerAccountComingSoon />
      }
    />
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.account + "/conta"}
      element={<Navigate to={TONECOS_COMMERCIAL_ROUTES.account} replace />}
    />
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.account + "/:section"}
      element={
        CUSTOMER_ACCOUNTS_VISIBLE ? (
          <CustomerSections />
        ) : (
          <CustomerAccountComingSoon />
        )
      }
    />
    <Route
      path={AUTH_ROUTES.paymentDetails}
      element={
        CUSTOMER_ACCOUNTS_VISIBLE ? (
          <PaymentDetails />
        ) : (
          <CustomerAccountComingSoon />
        )
      }
    />
    {/*
      Minha Conta da Nova Home no canal comercial: aqui os serviços
      comerciais estão ligados, então a página mostra a conta REAL do
      cliente logado (perfil, Coins e pedidos) em vez do exemplo. Com
      `chrome="shell"`, a página não renderiza o header/footer do
      concept — o shell comercial já tem a própria navegação. Mesmo
      portão de lançamento do `/perfil`: sem aprovação, "em breve".
    */}
    <Route
      path={PUBLIC_ROUTES.account}
      element={
        CUSTOMER_ACCOUNTS_VISIBLE ? (
          <NovaHomeAccount chrome="shell" />
        ) : (
          <CustomerAccountComingSoon />
        )
      }
    />
    <Route
      path={PUBLIC_ROUTES.novaHomeAccount}
      element={<Navigate to={PUBLIC_ROUTES.account} replace />}
    />
    <Route path={TONECOS_COMMERCIAL_ROUTES.recovery} element={<Recovery />} />
    <Route path={PUBLIC_ROUTES.quoteRequest} element={<Request />} />
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.history}
      element={
        CUSTOMER_ACCOUNTS_VISIBLE ? <Quotes /> : <CustomerAccountComingSoon />
      }
    />
    <Route
      path={TONECOS_COMMERCIAL_ROUTES.coins}
      element={
        isTonartCoinsPubliclyVisible() ? <Coins /> : <Navigate to="/" replace />
      }
    />
    <Route
      path={PUBLIC_ROUTES.plans}
      element={
        PUBLIC_SUBSCRIPTIONS_ENABLED ? (
          <SubscribeCollection />
        ) : (
          <SubscriptionUnavailable />
        )
      }
    />
    <Route
      path={AUTH_ROUTES.subscribeCollection}
      element={
        PUBLIC_SUBSCRIPTIONS_ENABLED ? (
          <SubscribeCollection />
        ) : (
          <SubscriptionUnavailable />
        )
      }
    />
  </>
);

const commercialRoutes: ReactNode = (
  <>
    {!RANK_SITE_LIVE && previousCustomerRoutes}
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
    <Route
      path={ADMIN_ROUTES.payments}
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
    <Route
      path={ADMIN_ROUTES.paymentMethods}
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
    <Route
      path={ADMIN_ROUTES.paymentKeys}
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
    <Route
      path={ADMIN_ROUTES.paymentCalculator}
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
    <Route
      path={ADMIN_ROUTES.preorders}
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
    <Route
      path={ADMIN_ROUTES.paymentDetails}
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
    {/* Sem conta aberta, o orçamento novo cai no pedido por e-mail. */}
    <Route path={PUBLIC_ROUTES.homeRankQuote} element={<RankQuote />} />
    {/* Nova identidade: mesmo portão de lançamento das contas do site. */}
    {(
      [
        [PUBLIC_ROUTES.homeRankAccess, <RankAccess />],
        [PUBLIC_ROUTES.homeRankRecovery, <RankRecovery />],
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
          rankAccountsOpen() ? page : <Navigate to={PUBLIC_ROUTES.homeRank} replace />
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
      renderCatalogMedia={(page) => (
        <PromotionSelectionProvider>{page}</PromotionSelectionProvider>
      )}
    />
  );
}
