import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import "./index.css";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { handOverHead } from "./lib/page-head";
import { watchForNewBuild } from "./lib/stale-build";

watchForNewBuild();
handOverHead();

// Escolha de build: a loja, ou a biblioteca somente leitura de
// catalogo.tonartstudio.com.br, que não pode carregar conta nem compra.
const App = lazy(
  import.meta.env.VITE_PUBLIC_CATALOG_MVP === "true"
    ? () => import("./PublicCatalogApp")
    : () => import("./TonecosCommercialApp"),
);

// As medições são um serviço da Vercel; em outra hospedagem o arquivo não existe.
const onVercel = !import.meta.env.VITE_CLOUDFLARE_PAGES;

createRoot(document.getElementById("root")!).render(
  <>
    <ErrorBoundary>
      <HelmetProvider>
        {/* Enquanto nada aparece, a abertura de `index.html` segura a tela. */}
        <Suspense fallback={null}>
          <App />
        </Suspense>
      </HelmetProvider>
    </ErrorBoundary>
    {onVercel && (
      <>
        <Analytics />
        <SpeedInsights />
      </>
    )}
  </>,
);
