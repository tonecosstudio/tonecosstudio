import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import "./index.css";
import { ErrorBoundary } from "./components/ErrorBoundary";

// Escolha de build: a loja, ou a biblioteca somente leitura de
// catalogo.tonartstudio.com.br, que não pode carregar conta nem compra.
const App = lazy(
  import.meta.env.VITE_PUBLIC_CATALOG_MVP === "true"
    ? () => import("./PublicCatalogApp")
    : () => import("./TonecosCommercialApp"),
);

createRoot(document.getElementById("root")!).render(
  <>
    <ErrorBoundary>
      <HelmetProvider>
        <Suspense
          fallback={
            <div
              role="status"
              className="min-h-screen"
              aria-label="Carregando"
            />
          }
        >
          <App />
        </Suspense>
      </HelmetProvider>
    </ErrorBoundary>
    <Analytics />
    <SpeedInsights />
  </>,
);
