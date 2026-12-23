import { Link } from "react-router-dom";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { PUBLIC_ROUTES } from "@/config/routes";

/** Espera ou recusa de acesso ao painel, no visual dele. */
export default function RankAdminGate({ status }: { status: "checking" | "denied" | "error" }) {
  return (
    <RankChrome rank="S" title="Painel" description="Administração da Tonart." inAccount>
      <section className="hr-section">
        <div className="hr-wrap hr-empty" role="status">
          {status === "checking" ? (
            <p>Conferindo sua permissão…</p>
          ) : (
            <>
              <h1>{status === "denied" ? "Esta área é da equipe" : "Não deu para conferir agora"}</h1>
              <p>{status === "denied" ? "Sua conta não possui autorização administrativa ativa." : "Recarregue a página para tentar de novo."}</p>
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
