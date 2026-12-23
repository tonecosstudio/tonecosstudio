import { Link } from "react-router-dom";
import { tonecosLoginReturnPath, tonecosRecoveryPath } from "@/config/routes";
import { useTonecosPasswordRecovery } from "@/hooks/auth/useTonecosPasswordRecovery";
import {
  actionClass,
  CommercialPage,
  fieldClass,
  panelClass,
  secondaryClass,
} from "./CommercialPage";
import PasswordField from "./PasswordField";

export default function TonecosPasswordRecoveryPage() {
  const {
    update,
    returnTo,
    verified,
    email,
    setEmail,
    password,
    setPassword,
    confirm,
    setConfirm,
    sending,
    error,
    notice,
    refreshSession,
    submit,
  } = useTonecosPasswordRecovery();

  return (
    <CommercialPage
      title={update ? "Criar nova senha" : "Recuperar acesso"}
      intro={
        update
          ? "Após validar o link recebido por e-mail, escolha uma nova senha para sua conta TONART Studio."
          : "Informe o e-mail cadastrado para receber as instruções de recuperação de senha."
      }
    >
      <div className={panelClass + " max-w-lg"}>
        {error && (
          <p
            role="alert"
            className="mb-5 border border-red-500/30 p-3 text-sm text-red-200"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mb-5 border border-white/20 p-3 text-sm text-white/80"
          >
            {notice}
          </p>
        )}
        {update && verified === null && (
          <p role="status">Verificando link de recuperação...</p>
        )}
        {update && verified === false && (
          <div className="space-y-4">
            <p className="text-sm text-white/70">
              Este link não possui uma sessão válida ou já expirou.
            </p>
            <button
              type="button"
              className={secondaryClass}
              onClick={() => {
                void refreshSession();
              }}
            >
              Verificar novamente
            </button>
            <Link
              className={secondaryClass}
              to={tonecosRecoveryPath(returnTo)}
            >
              Solicitar outro link
            </Link>
          </div>
        )}
        {(!update || verified === true) && (
          <form
            onSubmit={(event) => {
              void submit(event);
            }}
            className="space-y-5"
          >
            {!update ? (
              <label className="block space-y-2 text-sm">
                <span>E-mail da conta</span>
                <input
                  className={fieldClass}
                  type="email"
                  required
                  autoComplete="email"
                  maxLength={320}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
            ) : (
              <>
                <PasswordField
                  label="Nova senha"
                  value={password}
                  onChange={setPassword}
                  required
                  minLength={12}
                  autoComplete="new-password"
                />
                <PasswordField
                  label="Confirmar nova senha"
                  visibilityLabel="confirmação da senha"
                  value={confirm}
                  onChange={setConfirm}
                  required
                  minLength={12}
                  autoComplete="new-password"
                />
                <p className="text-xs text-white/55">
                  Use pelo menos 12 caracteres com maiúscula, minúscula, número
                  e símbolo.
                </p>
              </>
            )}
            <button type="submit" className={actionClass} disabled={sending}>
              {sending
                ? "Processando..."
                : update
                  ? "Salvar nova senha"
                  : "Enviar instruções"}
            </button>
          </form>
        )}
        <Link
          className={secondaryClass + " mt-6"}
          to={tonecosLoginReturnPath(returnTo)}
        >
          Voltar ao login
        </Link>
      </div>
    </CommercialPage>
  );
}
