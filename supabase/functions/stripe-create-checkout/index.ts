// Stripe Checkout session creation for catalog quotes.
//
// The browser sends ONLY { quoteId, paymentType }. The amount is derived
// here, server-side, from the quote row -- the same values the database
// re-validates when the webhook registers the payment. Fail-closed: without
// STRIPE_PAYMENTS_ENABLED=true and the Stripe secret, every call is a 503.

import { getCorsHeaders, handleOptions } from "../_shared/cors.ts";
import { checkRateLimit, RATE_LIMITS } from "../_shared/rate-limit.ts";
import { getClaims, getServiceClient } from "../_shared/supabase.ts";
import {
  createStripeCheckoutSession,
  type StripePaymentType,
} from "../_shared/stripe.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 1024;
const SESSION_TTL_SECONDS = 24 * 60 * 60; // Owner decision pending; design §8.3 recommends 24h.

interface QuoteRow {
  id: string;
  user_id: string;
  status: string;
  is_preorder: boolean | null;
  payment_status: string | null;
  total_amount: number | null;
  deposit_amount: number | null;
  remaining_amount: number | null;
  ready_for_final_payment: boolean | null;
}

function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function toCents(amount: number): number | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cents = Math.round(amount * 100);
  // Reject amounts that are not exact to the centavo.
  if (Math.abs(amount * 100 - cents) > 1e-6) return null;
  return cents;
}

/** Server-side mirror of the eligibility the register RPC enforces. */
async function expectedAmountCents(
  supabase: ReturnType<typeof getServiceClient>,
  quote: QuoteRow,
  paymentType: StripePaymentType,
): Promise<number | null> {
  if (quote.status !== "answered") return null;
  const paymentStatus = quote.payment_status ?? "pending";

  if (paymentType === "deposit") {
    if (!quote.is_preorder || paymentStatus !== "pending") return null;
    if (quote.deposit_amount === null || quote.total_amount === null) return null;
    if (quote.total_amount <= quote.deposit_amount) return null;
    return toCents(quote.deposit_amount);
  }
  if (paymentType === "final") {
    if (!quote.is_preorder || paymentStatus !== "deposit_paid") return null;
    if (!quote.ready_for_final_payment) return null;
    if (quote.remaining_amount === null || quote.deposit_amount === null) return null;
    if (quote.total_amount === null) return null;
    if (quote.remaining_amount !== quote.total_amount - quote.deposit_amount) {
      return null;
    }
    return toCents(quote.remaining_amount);
  }
  // full
  if (quote.is_preorder || paymentStatus !== "pending") return null;
  if (quote.total_amount === null || quote.total_amount <= 0) return null;
  const { data, error } = await supabase
    .from("quote_payments")
    .select("amount")
    .eq("quote_id", quote.id)
    .eq("status", "completed");
  if (error) return null;
  const paid = (data ?? []).reduce(
    (sum, row) => sum + Number((row as { amount: number }).amount),
    0,
  );
  const due = Math.round((quote.total_amount - paid) * 100) / 100;
  if (quote.remaining_amount !== null && quote.remaining_amount !== due) {
    return null;
  }
  return toCents(due);
}

function descriptionFor(paymentType: StripePaymentType): string {
  if (paymentType === "deposit") return "TONART - Entrada da encomenda";
  if (paymentType === "final") return "TONART - Saldo da encomenda";
  return "TONART - Pagamento do orcamento";
}

Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== "POST") {
    return json(req, { error: "method_not_allowed" }, 405);
  }

  const secretKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (Deno.env.get("STRIPE_PAYMENTS_ENABLED") !== "true" || !secretKey) {
    return json(req, { error: "stripe_payments_disabled" }, 503);
  }
  const siteUrl = Deno.env.get("SITE_URL");
  if (!siteUrl) return json(req, { error: "stripe_not_configured" }, 503);

  let userId: string;
  try {
    const { claims } = await getClaims(req);
    userId = String(claims.sub);
  } catch {
    return json(req, { error: "unauthorized" }, 401);
  }

  const rateLimited = await checkRateLimit(
    req,
    "stripe-create-checkout",
    RATE_LIMITS.PURCHASE,
    userId,
  );
  if (rateLimited) return rateLimited;

  let bodyText: string;
  try {
    bodyText = await req.text();
  } catch {
    return json(req, { error: "invalid_request" }, 400);
  }
  if (new TextEncoder().encode(bodyText).length > MAX_BODY_BYTES) {
    return json(req, { error: "request_too_large" }, 413);
  }
  let payload: { quoteId?: unknown; paymentType?: unknown };
  try {
    payload = JSON.parse(bodyText) as typeof payload;
  } catch {
    return json(req, { error: "invalid_request" }, 400);
  }
  const quoteId = payload.quoteId;
  const paymentType = payload.paymentType;
  if (
    typeof quoteId !== "string" ||
    !UUID_PATTERN.test(quoteId) ||
    (paymentType !== "deposit" && paymentType !== "final" && paymentType !== "full")
  ) {
    return json(req, { error: "invalid_request" }, 400);
  }

  const supabase = getServiceClient();
  const { data: quoteData, error: quoteError } = await supabase
    .from("quotes")
    .select(
      "id, user_id, status, is_preorder, payment_status, total_amount, deposit_amount, remaining_amount, ready_for_final_payment",
    )
    .eq("id", quoteId)
    .maybeSingle();
  if (quoteError) return json(req, { error: "quote_unavailable" }, 503);
  const quote = quoteData as QuoteRow | null;
  if (!quote || quote.user_id !== userId) {
    return json(req, { error: "quote_not_payable" }, 403);
  }

  const amountCents = await expectedAmountCents(supabase, quote, paymentType);
  if (amountCents === null) {
    return json(req, { error: "quote_not_payable" }, 409);
  }

  // Reuse a still-open session for the same (quote, payment type) instead of
  // piling up sessions when the customer clicks twice.
  const nowIso = new Date().toISOString();
  const { data: openRows } = await supabase
    .from("stripe_checkout_sessions")
    .select("id, checkout_url, amount_cents, expires_at")
    .eq("quote_id", quoteId)
    .eq("payment_type", paymentType)
    .eq("status", "open")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(1);
  const open = (openRows ?? [])[0] as
    | { checkout_url: string | null; amount_cents: number }
    | undefined;
  if (open?.checkout_url && open.amount_cents === amountCents) {
    return json(req, { url: open.checkout_url });
  }

  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  // Return landings keep the exact "/meus-orcamentos?quote=<uuid>" shape the
  // route table already allows; the page reads the payment state from the
  // database (the webhook), never from the return URL.
  const quotesUrl = `${siteUrl.replace(/\/$/, "")}/meus-orcamentos?quote=${quoteId}`;
  let session;
  try {
    session = await createStripeCheckoutSession({
      secretKey,
      quoteId,
      paymentType,
      amountCents,
      description: descriptionFor(paymentType),
      successUrl: quotesUrl,
      cancelUrl: quotesUrl,
      expiresAtUnixSeconds: expiresAt,
    });
  } catch {
    return json(req, { error: "stripe_unavailable" }, 502);
  }
  if (!session.url) return json(req, { error: "stripe_unavailable" }, 502);

  const { error: insertError } = await supabase
    .from("stripe_checkout_sessions")
    .insert({
      quote_id: quoteId,
      user_id: userId,
      payment_type: paymentType,
      amount_cents: amountCents,
      stripe_session_id: session.id,
      checkout_url: session.url,
      status: "open",
      expires_at: new Date(expiresAt * 1000).toISOString(),
    });
  if (insertError) {
    // The session exists at Stripe but we could not record it: refuse to
    // hand out a URL whose payment we might fail to reconcile.
    return json(req, { error: "stripe_unavailable" }, 502);
  }

  return json(req, { url: session.url });
});
