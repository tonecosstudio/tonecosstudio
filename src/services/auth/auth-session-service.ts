import { supabase } from "@/integrations/supabase/client";
import {
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "@/config/supabase-environment";
import {
  checkRateLimit,
  RATE_LIMITS,
  resetRateLimit,
  type RateLimitConfig,
} from "@/lib/security/rate-limiter";
import type { Session } from "@supabase/supabase-js";
import { TONART_LEGAL_DOCUMENT_VERSIONS } from "@/config/legal-document-versions";

type AuthRateLimitedAction =
  | "login"
  | "signup"
  | "password-reset"
  | "confirmation-resend";

function normalizeAuthSubject(email: string): string {
  return email.trim().toLowerCase();
}

function buildAuthRateLimitKey(action: AuthRateLimitedAction, email: string): string {
  return `auth:${action}:${normalizeAuthSubject(email)}`;
}

function assertAuthRateLimit(
  action: AuthRateLimitedAction,
  email: string,
  config: RateLimitConfig,
): string {
  const key = buildAuthRateLimitKey(action, email);
  const rateLimit = checkRateLimit(key, config);

  if (!rateLimit.allowed) {
    throw new Error(
      config.message ?? `Muitas tentativas. Tente novamente em ${rateLimit.retryAfter}s.`,
    );
  }

  return key;
}

function normalizeAuthError(error: { message?: string }): Error {
  const message = error.message ?? "Erro de autenticacao.";

  if (message.includes("429") || /rate limit/i.test(message)) {
    return new Error("Muitas tentativas. Aguarde alguns minutos.");
  }

  return error instanceof Error ? error : new Error(message);
}

/**
 * Read the existing Supabase Auth signup policy; do not duplicate it in UI
 * flags. If settings cannot be verified, keep visitor signup closed without
 * affecting existing account sign-in or password recovery.
 */
export async function getTonecosPublicSignupEnabled(): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7_000);
  try {
    const response = await fetch(new URL("/auth/v1/settings", SUPABASE_URL), {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const settings: unknown = await response.json();
    if (!settings || typeof settings !== "object") return false;
    const auth = settings as {
      disable_signup?: unknown;
      external?: { email?: unknown };
    };
    return auth.disable_signup === false && auth.external?.email === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getCurrentAuthSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    throw new Error(`Failed to get session: ${error.message}`);
  }

  return data.session ?? null;
}

export function subscribeToAuthSessionChanges(
  onSessionChange: (session: Session | null) => void,
): () => void {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    onSessionChange(session);
  });

  return () => data.subscription.unsubscribe();
}

export async function signInWithPasswordCredentials(params: {
  email: string;
  password: string;
}) {
  const rateLimitKey = assertAuthRateLimit("login", params.email, RATE_LIMITS.login);
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizeAuthSubject(params.email),
    password: params.password,
  });

  if (error) throw normalizeAuthError(error);
  if (!data?.user || !data.session) throw new Error("tonecos_login_incomplete");
  resetRateLimit(rateLimitKey);
  return data.user.id;
}

export async function signUpWithPasswordCredentials(params: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  emailRedirectTo: string;
  legalAcceptance: { termsAccepted: boolean; privacyAccepted: boolean };
}) {
  if (params.legalAcceptance?.termsAccepted !== true || params.legalAcceptance?.privacyAccepted !== true) {
    throw new Error("tonart_legal_acceptance_required");
  }
  assertAuthRateLimit("signup", params.email, RATE_LIMITS.register);
  const { data, error } = await supabase.auth.signUp({
    email: normalizeAuthSubject(params.email),
    password: params.password,
    options: {
      emailRedirectTo: params.emailRedirectTo,
      data: {
        full_name: params.fullName,
        ...(params.phone ? { phone: params.phone } : {}),
        tonart_terms_accepted: true,
        tonart_privacy_accepted: true,
        tonart_terms_version: TONART_LEGAL_DOCUMENT_VERSIONS.terms,
        tonart_privacy_version: TONART_LEGAL_DOCUMENT_VERSIONS.privacy,
      },
    },
  });

  if (error) {
    throw normalizeAuthError(error);
  }

  // A successful registration must still count toward the per-email limit.
  return { userId: data.user?.id ?? null, emailConfirmationRequired: !data.session };
}

export async function resendSignupConfirmation(params: {
  email: string;
  emailRedirectTo: string;
}): Promise<void> {
  assertAuthRateLimit(
    "confirmation-resend",
    params.email,
    RATE_LIMITS.passwordReset,
  );
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: normalizeAuthSubject(params.email),
    options: {
      emailRedirectTo: params.emailRedirectTo,
    },
  });

  if (error) throw normalizeAuthError(error);
  // Sending a message successfully is not permission to bypass the next cooldown.
}

export async function signInWithGoogleOAuth(redirectTo: string) {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
    },
  });

  if (error) throw error;
}

export async function signOutCurrentSession() {
  const { error } = await supabase.auth.signOut();

  if (error) throw error;
}

export async function sendPasswordResetEmail(params: {
  email: string;
  redirectTo: string;
}): Promise<void> {
  assertAuthRateLimit(
    "password-reset",
    params.email,
    RATE_LIMITS.passwordReset,
  );
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeAuthSubject(params.email), {
    redirectTo: params.redirectTo,
  });

  if (error) {
    throw normalizeAuthError(error);
  }
  // Preserve successful reset requests in the cooldown; Supabase also limits sends.
}
