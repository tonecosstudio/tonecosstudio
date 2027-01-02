import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CollectorCard } from "@/components/home-rank/CollectorCard";
import { PasswordChecks } from "@/components/home-rank/PasswordChecks";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { isPasswordPolicyCompliant } from "@/config/auth";
import { rankAccountsOpen } from "@/components/home-rank/access";
import { afterLogin } from "@/config/rank-routes";
import { MAKER_NAME } from "@/config/brand";
import { PUBLIC_ROUTES } from "@/config/routes";
import { useTonecosSignupAvailability } from "@/hooks/auth/useTonecosSignupAvailability";
import { useCoinsRules } from "@/hooks/useCoinsRules";
import { useCollectorSession } from "@/hooks/useCollectorSession";
import { useCollectorSettings } from "@/hooks/useCollector";
import { commercialAccountErrorText } from "@/pages/commercial/commercial-account-error-text";
import { DEFAULT_COLLECTOR_SETTINGS } from "@/services/collector/collector-settings-service";
import {
  isTonecosLocalPreviewEnabled,
  registerTonecosAccount,
  resendTonecosSignupConfirmation,
  signInTonecosAccount,
  updateMyTonecosProfile,
} from "@/services/customer/tonecos-account-service";
import { EMAIL_LINK_TEXT, emailLinkReturn } from "./email-link";

export default function RankAccessPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  // `next` é o nome usado pelos links de e-mail e pelo painel antigo.
  const next = afterLogin(params.get("depois") ?? params.get("next"));

  const local = isTonecosLocalPreviewEnabled();
  const session = useCollectorSession();
  const remoteSignup = useTonecosSignupAvailability(!local);
  const signup = local
    ? "enabled"
    : rankAccountsOpen()
      ? remoteSignup
      : "disabled";
  // Lido uma vez: o login automático limpa o endereço logo depois.
  const [emailLink] = useState(() =>
    emailLinkReturn(window.location.search, window.location.hash),
  );
  const [wantsLogin, setWantsLogin] = useState(
    params.get("modo") === "entrar" || emailLink !== null,
  );
  const creating = !wantsLogin && signup !== "disabled";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [veteran, setVeteran] = useState(next === PUBLIC_ROUTES.homeRankPieces);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [resent, setResent] = useState(false);

  const coinsRules = useCoinsRules().data?.rules;
  const settings = useCollectorSettings().data ?? DEFAULT_COLLECTOR_SETTINGS;

  if (session.data && !local) return <Navigate to={next} replace />;

  const enter = async () => {
    await queryClient.invalidateQueries({ queryKey: ["collector-session"] });
    await queryClient.invalidateQueries({ queryKey: ["my-collector-card"] });
    navigate(creating && veteran ? PUBLIC_ROUTES.homeRankPieces : next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (creating && !isPasswordPolicyCompliant(password)) {
      setError("A senha ainda não cumpre todos os itens da lista.");
      return;
    }
    setBusy(true);
    try {
      if (local) {
        // Prévia local: não existe login; só o nome digitado vai para o card.
        if (creating)
          await updateMyTonecosProfile({ fullName: name, phone: "" });
        await enter();
      } else if (creating) {
        const result = await registerTonecosAccount({
          email,
          password,
          fullName: name,
          legalAcceptance: {
            termsAccepted: accepted,
            privacyAccepted: accepted,
          },
        });
        setPassword("");
        if (result.emailConfirmationRequired) setConfirming(true);
        else await enter();
      } else {
        await signInTonecosAccount(email, password);
        setPassword("");
        await enter();
      }
    } catch (reason) {
      // Senha certa, e-mail ainda não confirmado: oferece outro link.
      if (/email not confirmed/i.test(String(reason))) {
        setPassword("");
        setConfirming(true);
      } else setError(commercialAccountErrorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError("");
    try {
      await resendTonecosSignupConfirmation(email);
      setResent(true);
    } catch (reason) {
      setError(commercialAccountErrorText(reason));
    }
  };

  return (
    <RankChrome
      rank="S"
      title={creating ? "Criar conta" : "Entrar"}
      description="Crie sua conta TONART Studio para ter seu card de colecionador, acompanhar pedidos e assinar coleções."
    >
      <section className="hr-hero hr-access">
        <div className="hr-wrap">
          <div className="hr-access-card">
            <h1>
              {creating
                ? "Crie seu card de colecionador"
                : "Seu card está te esperando"}
            </h1>
            <CollectorCard
              pieces={0}
              points={0}
              pointsRules={settings.points}
              coinsRules={coinsRules}
              name={
                creating
                  ? name.trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 18)
                  : ""
              }
            />
          </div>

          {confirming ? (
            <div className="hr-panel" role="status">
              <h2>Confirme seu e-mail</h2>
              <p>
                Enviamos um link para <b>{email}</b>. Abra o link para ativar a
                conta e depois entre com sua senha. Se não chegar, olhe o spam.
              </p>
              {veteran && (
                <p>
                  Assim que entrar, use “Registrar minhas peças” na sua conta
                  para trazer sua coleção.
                </p>
              )}
              {error && (
                <p className="hr-error" role="alert">
                  {error}
                </p>
              )}
              <div className="hr-actions">
                <button
                  type="button"
                  className="hr-button"
                  onClick={() => {
                    setConfirming(false);
                    setWantsLogin(true);
                  }}
                >
                  Já confirmei, entrar
                </button>
                <button
                  type="button"
                  className="hr-link"
                  disabled={resent}
                  onClick={() => void resend()}
                >
                  {resent ? "Link reenviado" : "Reenviar o link"}
                </button>
              </div>
            </div>
          ) : (
            <form className="hr-panel" onSubmit={submit}>
              <div
                className="hr-modes"
                role="group"
                aria-label="Tipo de acesso"
              >
                <button
                  type="button"
                  aria-pressed={creating}
                  disabled={signup === "disabled"}
                  onClick={() => setWantsLogin(false)}
                >
                  Criar conta
                </button>
                <button
                  type="button"
                  aria-pressed={!creating}
                  onClick={() => setWantsLogin(true)}
                >
                  Já tenho conta
                </button>
              </div>
              {emailLink && !creating && (
                <p className="hr-ok" role="status">
                  {EMAIL_LINK_TEXT[emailLink]}
                </p>
              )}
              {signup === "disabled" && (
                <p className="hr-note">Novos cadastros abrem em breve.</p>
              )}
              {creating && (
                <label>
                  Nome
                  <input
                    required
                    maxLength={160}
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
              )}
              <label>
                E-mail
                <input
                  required
                  type="email"
                  maxLength={320}
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label>
                Senha
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  autoComplete={creating ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              <label className="hr-check">
                <input
                  type="checkbox"
                  checked={showPassword}
                  onChange={(event) => setShowPassword(event.target.checked)}
                />
                Mostrar senha
              </label>
              {creating ? (
                <>
                  <PasswordChecks value={password} />
                  <label className="hr-check hr-check-box">
                    <input
                      type="checkbox"
                      checked={veteran}
                      onChange={(event) => setVeteran(event.target.checked)}
                    />
                    <span>
                      <b>Já comprei da {MAKER_NAME}</b>
                      Depois do cadastro você registra as peças que já tem.
                    </span>
                  </label>
                  <label className="hr-check">
                    <input
                      required
                      type="checkbox"
                      checked={accepted}
                      onChange={(event) => setAccepted(event.target.checked)}
                    />
                    <span>
                      Li e aceito os{" "}
                      <Link
                        className="hr-link"
                        to={PUBLIC_ROUTES.homeRankTerms}
                        target="_blank"
                      >
                        Termos
                      </Link>{" "}
                      e a{" "}
                      <Link
                        className="hr-link"
                        to={PUBLIC_ROUTES.homeRankPrivacy}
                        target="_blank"
                      >
                        Política de Privacidade
                      </Link>
                    </span>
                  </label>
                </>
              ) : (
                <Link className="hr-link" to={PUBLIC_ROUTES.homeRankRecovery}>
                  Esqueci minha senha
                </Link>
              )}
              {error && (
                <p className="hr-error" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="hr-button"
                disabled={busy || (creating && signup === "checking")}
              >
                {busy ? "Aguarde…" : creating ? "Criar conta" : "Entrar"}
              </button>
              {local && (
                <p className="hr-note">
                  Prévia local: nada é enviado e nenhuma conta é criada.
                </p>
              )}
            </form>
          )}
        </div>
      </section>
    </RankChrome>
  );
}
