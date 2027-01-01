import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { PUBLIC_ROUTES } from "@/config/routes";
import {
  useCollectorSession,
  type CollectorSession,
} from "@/hooks/useCollectorSession";
import { RankChrome } from "./RankChrome";

/** Portão de sessão: sem login, leva ao acesso e volta para a mesma página. */
export function SignedInOnly({
  children,
}: {
  children: (session: CollectorSession) => ReactNode;
}) {
  const { pathname, search } = useLocation();
  const session = useCollectorSession();
  if (session.data) return <>{children(session.data)}</>;
  if (session.data === null) {
    return (
      <Navigate
        to={`${PUBLIC_ROUTES.homeRankAccess}?modo=entrar&depois=${encodeURIComponent(pathname + search)}`}
        replace
      />
    );
  }
  return (
    <RankChrome
      rank="S"
      title="Minha conta"
      description="Conta de colecionador TONART Studio."
    >
      <section className="hr-section">
        <div className="hr-wrap" role="status">
          {session.isError ? (
            <>
              <p>Não foi possível abrir sua conta agora.</p>
              <button
                type="button"
                className="hr-button hr-gap"
                onClick={() => void session.refetch()}
              >
                Tentar de novo
              </button>
            </>
          ) : (
            <p>Abrindo sua conta…</p>
          )}
        </div>
      </section>
    </RankChrome>
  );
}
