import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { PUBLIC_ROUTES } from "@/config/routes";
import { useCollectorSession } from "@/hooks/useCollectorSession";
import { signOutTonecosAccount } from "@/services/customer/tonecos-account-service";

/** Conta sem permissão: mostra qual está aberta e deixa trocar ali mesmo. */
function Denied() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const email = useCollectorSession().data?.email;
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const switchAccount = async () => {
    setLeaving(true);
    setFailed(false);
    try {
      await signOutTonecosAccount();
      queryClient.clear();
      navigate(
        `${PUBLIC_ROUTES.homeRankAccess}?modo=entrar&depois=${encodeURIComponent(pathname + search)}`,
        { replace: true },
      );
    } catch {
      setFailed(true);
      setLeaving(false);
    }
  };

  return (
    <>
      <h1>Esta área é da equipe</h1>
      <p>
        {email ? (
          <>
            Você entrou como <strong>{email}</strong>, que é uma conta de
            cliente.
          </>
        ) : (
          "Você entrou com uma conta de cliente."
        )}{" "}
        Para abrir o painel, entre com a conta da equipe.
      </p>
      <button
        type="button"
        className="hr-button"
        disabled={leaving}
        onClick={() => void switchAccount()}
      >
        {leaving ? "Saindo…" : "Trocar de conta"}
      </button>
      {failed && <p role="alert">Não deu para sair da conta. Tente de novo.</p>}
      <p className="hr-gap">
        <Link className="hr-link" to={PUBLIC_ROUTES.homeRank}>
          Voltar para a home
        </Link>
      </p>
    </>
  );
}

/** Espera ou recusa de acesso ao painel, no visual dele. */
export default function RankAdminGate({
  status,
}: {
  status: "checking" | "denied" | "error";
}) {
  return (
    <RankChrome
      rank="S"
      title="Painel"
      description="Administração da TONART Studio."
      inAccount
    >
      <section className="hr-section">
        <div className="hr-wrap hr-empty" role="status">
          {status === "checking" && <p>Conferindo sua permissão…</p>}
          {status === "denied" && <Denied />}
          {status === "error" && (
            <>
              <h1>Não deu para conferir agora</h1>
              <p>Recarregue a página para tentar de novo.</p>
              <Link className="hr-button" to={PUBLIC_ROUTES.homeRank}>
                Voltar para a home
              </Link>
            </>
          )}
        </div>
      </section>
    </RankChrome>
  );
}
