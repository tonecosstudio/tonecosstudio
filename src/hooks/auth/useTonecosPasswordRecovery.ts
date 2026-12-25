import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  resolveTonecosCustomerReturnPath,
  tonecosLoginReturnPath,
  tonecosRecoveryPath,
} from "@/config/routes";
import { isPasswordPolicyCompliant } from "@/config/auth";
import { commercialAccountErrorText } from "@/pages/commercial/commercial-account-error-text";
import {
  completeTonecosPasswordRecovery,
  requestTonecosPasswordReset,
  verifyTonecosPasswordRecoveryToken,
} from "@/services/customer/tonecos-account-service";

/**
 * Recuperação de senha, sem visual: pedir o link e, com o link do e-mail,
 * criar a senha nova. Usada pela página atual e pela nova identidade.
 */
export function useTonecosPasswordRecovery(loginPath?: string) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const update = params.get("action") === "update";
  const returnTo = resolveTonecosCustomerReturnPath(params.get("next"));
  const recoveryToken = params.get("token_hash");
  const recoveryType = params.get("type");
  // The one-time proof is kept only in memory after clearing the URL.
  // This permits retrying a transient verification failure without leaking
  // the token back into browser history.
  const recoveryTokenRef = useRef(recoveryToken);
  const recoveryTypeRef = useRef(recoveryType);
  const validationStarted = useRef(false);
  const [verified, setVerified] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refreshSession = useCallback(async () => {
    setError("");
    setVerified(null);
    // Remove any one-time token from the URL, including malformed links.
    if (recoveryToken) {
      navigate(tonecosRecoveryPath(returnTo, true), { replace: true });
    }
    const token = recoveryTokenRef.current;
    try {
      // An ordinary signed-in session is never proof of recovery ownership.
      if (!token || recoveryTypeRef.current !== "recovery") {
        setVerified(false);
        setError(
          "Não foi possível validar o link. Solicite um novo e-mail de recuperação.",
        );
        return;
      }
      // Supabase Auth verifies the token and returns the authenticated owner.
      // Do not make a redundant getUser request which could fail after the OTP
      // has already been consumed.
      const verifiedUserId = await verifyTonecosPasswordRecoveryToken(token);
      recoveryTokenRef.current = null;
      setVerified(Boolean(verifiedUserId));
      if (!verifiedUserId)
        setError(
          "Não foi possível validar o link. Solicite um novo e-mail de recuperação.",
        );
    } catch {
      setVerified(false);
      setError(
        "Não foi possível validar o link. Ele pode ter expirado ou já ter sido utilizado.",
      );
    }
  }, [navigate, recoveryToken, returnTo]);
  useEffect(() => {
    if (update && !validationStarted.current) {
      validationStarted.current = true;
      void refreshSession();
    }
  }, [update, refreshSession]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setError("");
    setNotice("");
    setSending(true);
    try {
      if (update) {
        if (!verified) throw new Error("tonecos_recovery_session_required");
        if (password !== confirm) throw new Error("As senhas não coincidem.");
        if (!isPasswordPolicyCompliant(password))
          throw new Error("A senha não cumpre os requisitos de segurança.");
        await completeTonecosPasswordRecovery(password);
        setPassword("");
        setConfirm("");
        navigate(loginPath ?? tonecosLoginReturnPath(returnTo), {
          replace: true,
          state: { recovered: true },
        });
      } else {
        await requestTonecosPasswordReset(email, returnTo);
        setNotice(
          "Se o e-mail estiver cadastrado, enviaremos um link de recuperação. Confira sua caixa de entrada.",
        );
      }
    } catch (err) {
      setError(commercialAccountErrorText(err));
    } finally {
      setSending(false);
    }
  }

  return {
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
  };
}
