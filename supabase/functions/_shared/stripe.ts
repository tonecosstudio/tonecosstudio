/**
 * Minimal Stripe core for Edge Functions: Checkout session creation over the
 * REST API and webhook signature verification with WebCrypto.
 *
 * Deliberately dependency-free (no Stripe SDK, no Deno globals): every secret
 * is passed in by the caller, so this module can be unit-tested outside the
 * Edge runtime. Only the surface TONART uses is implemented.
 */

export const STRIPE_API_VERSION = "2024-06-20";
const STRIPE_API_BASE = "https://api.stripe.com/v1";
const WEBHOOK_TOLERANCE_SECONDS = 300;

export type StripePaymentType = "deposit" | "final" | "full";

export interface StripeCheckoutSession {
  id: string;
  url: string | null;
  status: string | null;
  payment_status: string | null;
  payment_intent: string | { id: string } | null;
  amount_total: number | null;
  currency: string | null;
  expires_at: number | null;
  client_reference_id: string | null;
  metadata: Record<string, string>;
  payment_method_types: string[];
}

export interface StripePaymentIntent {
  id: string;
  status: string | null;
  amount: number | null;
  currency: string | null;
  metadata: Record<string, string>;
  latest_charge: string | { id: string } | null;
}

export interface StripeWebhookEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

function flattenForm(
  value: unknown,
  prefix: string,
  out: URLSearchParams,
): void {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => flattenForm(item, `${prefix}[${index}]`, out));
    return;
  }
  if (typeof value === "object") {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      flattenForm(item, prefix ? `${prefix}[${key}]` : key, out);
    }
    return;
  }
  out.append(prefix, String(value));
}

export function encodeStripeForm(params: Record<string, unknown>): string {
  const out = new URLSearchParams();
  flattenForm(params, "", out);
  return out.toString();
}

async function stripeRequest<T>(
  secretKey: string,
  path: string,
  params?: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(`${STRIPE_API_BASE}${path}`, {
    method: params ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Stripe-Version": STRIPE_API_VERSION,
      ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: params ? encodeStripeForm(params) : undefined,
  });
  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: { code?: string; message?: string } })
    | null;
  if (!response.ok || !payload || payload.error) {
    // Never surface Stripe's raw message (it can echo request data); the
    // status and error code are enough for logs and reconciliation.
    throw new Error(
      `stripe_request_failed:${response.status}:${payload?.error?.code ?? "unknown"}`,
    );
  }
  return payload;
}

export interface CreateCheckoutSessionInput {
  secretKey: string;
  quoteId: string;
  paymentType: StripePaymentType;
  amountCents: number;
  description: string;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string | null;
  expiresAtUnixSeconds: number;
  /** Owner decision pending (design §8.2); keep false until decided. */
  cardInstallmentsEnabled?: boolean;
}

export async function createStripeCheckoutSession(
  input: CreateCheckoutSessionInput,
): Promise<StripeCheckoutSession> {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error("stripe_amount_invalid");
  }
  const metadata = {
    quote_id: input.quoteId,
    payment_type: input.paymentType,
  };
  const session = await stripeRequest<StripeCheckoutSession>(
    input.secretKey,
    "/checkout/sessions",
    {
      mode: "payment",
      payment_method_types: ["card", "pix"],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "brl",
            unit_amount: input.amountCents,
            product_data: { name: input.description },
          },
        },
      ],
      client_reference_id: input.quoteId,
      metadata,
      payment_intent_data: { metadata },
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      expires_at: input.expiresAtUnixSeconds,
      ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
      ...(input.cardInstallmentsEnabled
        ? { payment_method_options: { card: { installments: { enabled: true } } } }
        : {}),
    },
  );
  return session;
}

export async function retrieveStripeCheckoutSession(
  secretKey: string,
  sessionId: string,
): Promise<StripeCheckoutSession> {
  return stripeRequest<StripeCheckoutSession>(
    secretKey,
    `/checkout/sessions/${encodeURIComponent(sessionId)}`,
  );
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Verifies a Stripe webhook signature against the raw request body.
 * Returns the parsed event, or null when the signature/timestamp is invalid.
 * The payload must not be trusted (or even parsed for business data) before
 * this returns non-null.
 */
export async function verifyStripeWebhookEvent(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  nowUnixSeconds: number = Math.floor(Date.now() / 1000),
): Promise<StripeWebhookEvent | null> {
  if (!signatureHeader || !webhookSecret) return null;

  let timestamp: string | null = null;
  const signatures: string[] = [];
  for (const part of signatureHeader.split(",")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === "t") timestamp = value;
    if (key === "v1") signatures.push(value);
  }
  if (!timestamp || signatures.length === 0) return null;

  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) return null;
  if (Math.abs(nowUnixSeconds - timestampSeconds) > WEBHOOK_TOLERANCE_SECONDS) {
    return null;
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(webhookSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(`${timestamp}.${rawBody}`),
    ),
  );

  const matched = signatures.some((signature) => {
    const candidate = hexToBytes(signature);
    return candidate !== null && constantTimeEqual(candidate, mac);
  });
  if (!matched) return null;

  try {
    const parsed = JSON.parse(rawBody) as StripeWebhookEvent;
    if (typeof parsed?.id !== "string" || typeof parsed?.type !== "string") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** PaymentIntent id from a session object, whatever shape Stripe sent. */
export function paymentIntentIdOf(
  session: Pick<StripeCheckoutSession, "payment_intent">,
): string | null {
  if (!session.payment_intent) return null;
  return typeof session.payment_intent === "string"
    ? session.payment_intent
    : session.payment_intent.id;
}

/** BRL cents (Stripe integer) -> exact decimal string for the SQL RPC. */
export function centsToDecimalString(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error("stripe_amount_invalid");
  }
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return `${whole}.${fraction}`;
}
