import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { CONTACT } from "@/config/constants";
import { log } from "@/lib/logger";
import { errorTracking } from "@/lib/error-tracking";
import { buildSafeMailtoHref } from "@/lib/security/safe-open";
import { isReloadingForNewBuild } from "@/lib/stale-build";
import "./error-screen.css";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}
interface State {
  error: Error | null;
}

/** Última barreira: um erro em qualquer tela vira uma saída, não uma página em branco. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    if (isReloadingForNewBuild()) return;
    log.error("ErrorBoundary capturou um erro", {
      error,
      componentStack: errorInfo.componentStack,
    });
    this.props.onError?.(error, errorInfo);
    errorTracking.trackError(error, {
      componentStack: errorInfo.componentStack,
      source: "ErrorBoundary",
    });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // Vazio, a abertura de `index.html` segura a tela até a página recarregar.
    if (isReloadingForNewBuild()) return null;
    if (this.props.fallback) return this.props.fallback;
    const mail = buildSafeMailtoHref(CONTACT.CONTACT_EMAIL);
    return (
      <main className="fail" role="alert">
        <div>
          <h1>Essa tela não abriu</h1>
          <p>
            Recarregue a página para tentar de novo. Seus pedidos e seus dados
            continuam salvos.
          </p>
          <div className="fail-actions">
            <button type="button" onClick={() => window.location.reload()}>
              Recarregar a página
            </button>
            <a href="/">Ir para o início</a>
            {mail && <a href={mail}>Falar com a gente</a>}
          </div>
          {import.meta.env.DEV && (
            <details>
              <summary>Detalhes do erro (desenvolvimento)</summary>
              <pre>{error.stack ?? String(error)}</pre>
            </details>
          )}
        </div>
      </main>
    );
  }
}
