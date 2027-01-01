import { useState } from "react";
import { Link } from "react-router-dom";
import { MailCheck } from "lucide-react";
import { PasswordChecks } from "@/components/home-rank/PasswordChecks";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { rankInfo } from "@/components/home-rank/ranks";
import { PUBLIC_ROUTES } from "@/config/routes";
import { useTonecosPasswordRecovery } from "@/hooks/auth/useTonecosPasswordRecovery";
import { isTonecosLocalPreviewEnabled } from "@/services/customer/tonecos-account-service";

const LOGIN = `${PUBLIC_ROUTES.homeRankAccess}?modo=entrar`;

/**
 * Pedir o link e criar a senha nova. O link do e-mail ainda abre em
 * `/recuperar-senha`; na troca para esta identidade, basta aquela rota
 * renderizar esta página, que já trata os dois passos.
 */
export default function RankRecoveryPage() {
  const recovery = useTonecosPasswordRecovery(LOGIN);
  const { update, verified, sending, error, notice } = recovery;
  const [show, setShow] = useState(false);
  const local = isTonecosLocalPreviewEnabled();
  const title = update ? "Crie uma senha nova" : "Esqueceu a senha? Acontece";

  return (
    <RankChrome
      rank="C"
      title={update ? "Criar senha nova" : "Recuperar senha"}
      description="Recupere o acesso à sua conta TONART Studio."
    >
      <section className="hr-hero hr-access hr-recovery">
        <div className="hr-wrap">
          <div>
            <h1>{title}</h1>
            <p>
              {update
                ? "Depois de salvar, você entra de novo com a senha nova."
                : "Suas peças, pontos e Coins continuam guardados. Mandamos um link para você voltar."}
            </p>
            <img src={rankInfo("C").cutout.src} alt="" />
          </div>
          {update && verified === null ? (
            <div className="hr-panel" role="status">
              <p>Conferindo seu link…</p>
            </div>
          ) : update && verified === false ? (
            <div className="hr-panel" role="alert">
              <h2>Este link não vale mais</h2>
              <p>
                Ele pode ter expirado ou já ter sido usado. Peça outro, leva um
                minuto.
              </p>
              <Link className="hr-button" to={PUBLIC_ROUTES.homeRankRecovery}>
                Pedir outro link
              </Link>
              <button
                type="button"
                className="hr-link"
                onClick={() => void recovery.refreshSession()}
              >
                Conferir de novo
              </button>
            </div>
          ) : notice ? (
            <div className="hr-panel" role="status">
              <MailCheck size={44} aria-hidden="true" />
              <h2>Olhe seu e-mail</h2>
              <p>
                Se <b>{recovery.email}</b> tiver uma conta, o link chega em
                instantes. Não chegou? Veja no spam.
              </p>
              <Link className="hr-button" to={LOGIN}>
                Voltar para entrar
              </Link>
            </div>
          ) : (
            <form
              className="hr-panel"
              onSubmit={(event) => void recovery.submit(event)}
            >
              {update ? (
                <>
                  <label>
                    Senha nova
                    <input
                      required
                      minLength={12}
                      type={show ? "text" : "password"}
                      autoComplete="new-password"
                      value={recovery.password}
                      onChange={(event) =>
                        recovery.setPassword(event.target.value)
                      }
                    />
                  </label>
                  <PasswordChecks value={recovery.password} />
                  <label>
                    Repita a senha nova
                    <input
                      required
                      minLength={12}
                      type={show ? "text" : "password"}
                      autoComplete="new-password"
                      value={recovery.confirm}
                      onChange={(event) =>
                        recovery.setConfirm(event.target.value)
                      }
                    />
                  </label>
                  <label className="hr-check">
                    <input
                      type="checkbox"
                      checked={show}
                      onChange={(event) => setShow(event.target.checked)}
                    />
                    Mostrar senhas
                  </label>
                </>
              ) : (
                <label>
                  E-mail da conta
                  <input
                    required
                    type="email"
                    maxLength={320}
                    autoComplete="email"
                    value={recovery.email}
                    onChange={(event) => recovery.setEmail(event.target.value)}
                  />
                </label>
              )}
              {error && (
                <p className="hr-error" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="hr-button"
                disabled={sending || local}
              >
                {sending
                  ? "Aguarde…"
                  : update
                    ? "Salvar senha nova"
                    : "Enviar link"}
              </button>
              {local && (
                <p className="hr-note">
                  Na prévia local nenhum e-mail é enviado.
                </p>
              )}
              <Link className="hr-link" to={LOGIN}>
                Lembrei, quero entrar
              </Link>
            </form>
          )}
        </div>
      </section>
    </RankChrome>
  );
}
