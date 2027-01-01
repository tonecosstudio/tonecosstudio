// Cliente mínimo da Stripe. A chave vive só em STRIPE_SECRET_KEY, nos segredos
// das funções: nunca no banco, no site ou no repositório.

export interface StripeSession {
  id: string;
  url: string | null;
  status: "open" | "complete" | "expired";
  payment_status: "paid" | "unpaid" | "no_payment_required";
  amount_total: number | null;
  currency: string | null;
  livemode: boolean;
  expires_at: number;
  payment_intent: string | null;
  payment_method_types?: string[];
  /** Só nas sessões de assinatura. */
  subscription?: string | null;
  customer?: string | null;
}

/** Fixa: cada conta nasce na versão do dia, e os campos mudam entre elas. */
const STRIPE_VERSION = "2026-09-30.endive";

export class StripeError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

function secretKey(): string {
  const key = Deno.env.get("STRIPE_SECRET_KEY")?.trim();
  if (!key) throw new StripeError("STRIPE_KEY_MISSING", 503);
  if (!/^(sk|rk)_(test|live)_\w+$/.test(key)) throw new StripeError("STRIPE_KEY_INVALID", 503);
  return key;
}

export const stripeIsLive = () => /^(sk|rk)_live_/.test(secretKey());

type Params = Record<string, string | number | boolean>;

export async function stripe<T>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params: Params = {},
  idempotencyKey?: string,
): Promise<T> {
  const body = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const query = method === "GET" && body.size ? `?${body}` : "";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secretKey()}`,
    "Stripe-Version": STRIPE_VERSION,
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const response = await fetch(`https://api.stripe.com/v1/${path}${query}`, {
    method,
    headers,
    body: method === "POST" ? body : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new StripeError(data?.error?.message ?? "Stripe", response.status, data?.error?.code);
  }
  return data as T;
}
