// Stripe webhook: the ONLY path that turns a Stripe payment into a quote
// payment. Access is the Stripe signature (verify_jwt is disabled for this
// function in supabase/config.toml); nothing in the payload is read before
// the signature verifies.
//
// Idempotency has three layers: the event id is recorded once
// (stripe_webhook_events), the register RPC is idempotent per
// PaymentIntent, and quote_payments has a partial unique index on
// stripe_payment_intent_id.
//
// Logs carry ids and error codes only -- never payloads or customer data.

import { getServiceClient } from "../_shared/supabase.ts";
import {
  paymentIntentIdOf,
  verifyStripeWebhookEvent,
  type StripeCheckoutSession,
  type StripePaymentIntent,
} from "../_shared/stripe.ts";

type SupabaseClient = ReturnType<typeof getServiceClient>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringField(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** SQLSTATEs that mean "this can never succeed on retry" (validation). */
function isPermanentRpcError(error: { code?: string }): boolean {
  return error.code === "22023" || error.code === "P0002";
}

async function markSessionStatus(
  supabase: SupabaseClient,
  sessionId: string,
  status: "paid" | "expired" | "failed",
  paymentIntentId: string | null,
): Promise<void> {
  await supabase
    .from("stripe_checkout_sessions")
    .update({
      status,
      ...(paymentIntentId ? { stripe_payment_intent_id: paymentIntentId } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_session_id", sessionId)
    .neq("status", "paid");
}

async function registerPaidPayment(
  supabase: SupabaseClient,
  input: {
    quoteId: string;
    paymentType: string;
    amountCents: number;
    paymentIntentId: string;
    eventId: string;
    methodHint: string | null;
  },
): Promise<{ ok: true } | { ok: false; permanent: boolean; code: string }> {
  const method = input.methodHint === "pix" ? "stripe_pix" : "stripe_card";
  const { error } = await supabase.rpc("register_stripe_quote_payment", {
    p_quote_id: input.quoteId,
    p_payment_type: input.paymentType,
    p_amount_cents: input.amountCents,
    p_payment_method: method,
    p_stripe_payment_intent_id: input.paymentIntentId,
    p_stripe_event_id: input.eventId,
  });
  if (!error) return { ok: true };
  return {
    ok: false,
    permanent: isPermanentRpcError(error),
    code: error.code ?? "unknown",
  };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (Deno.env.get("STRIPE_PAYMENTS_ENABLED") !== "true" || !webhookSecret) {
    return json({ error: "stripe_payments_disabled" }, 503);
  }

  const rawBody = await req.text();
  const event = await verifyStripeWebhookEvent(
    rawBody,
    req.headers.get("stripe-signature"),
    webhookSecret,
  );
  if (!event) return json({ error: "invalid_signature" }, 400);

  const supabase = getServiceClient();
  const object = asRecord(event.data?.object) ?? {};

  const sessionObject = event.type.startsWith("checkout.session.")
    ? (object as unknown as StripeCheckoutSession)
    : null;
  const sessionId = sessionObject?.id ?? stringField(object, "id") ?? null;
  const paymentIntentId = sessionObject
    ? paymentIntentIdOf(sessionObject)
    : event.type.startsWith("payment_intent.")
      ? stringField(object, "id")
      : null;

  // Layer 1: record the event id. A unique violation means Stripe is
  // re-delivering an event we already took responsibility for.
  const { error: insertError } = await supabase
    .from("stripe_webhook_events")
    .insert({
      stripe_event_id: event.id,
      event_type: event.type,
      stripe_session_id: sessionObject ? sessionId : null,
      stripe_payment_intent_id: paymentIntentId,
      processing_status: "received",
    });
  if (insertError) {
    if (insertError.code !== "23505") {
      return json({ error: "event_record_failed" }, 500);
    }
    // Re-delivery. Only a delivery that reached a final state is a true
    // duplicate; a previous attempt that died mid-processing (the row is
    // still 'received') must be processed now, not swallowed.
    const { data: existing } = await supabase
      .from("stripe_webhook_events")
      .select("processing_status")
      .eq("stripe_event_id", event.id)
      .maybeSingle();
    const priorStatus = (existing as { processing_status?: string } | null)
      ?.processing_status;
    if (priorStatus && priorStatus !== "received") {
      return json({ received: true, duplicate: true });
    }
  }

  const finish = async (
    status: "processed" | "rejected" | "recorded",
    note: string | null,
    httpStatus = 200,
  ): Promise<Response> => {
    await supabase
      .from("stripe_webhook_events")
      .update({
        processing_status: status,
        processing_note: note,
        processed_at: new Date().toISOString(),
      })
      .eq("stripe_event_id", event.id);
    return json({ received: true }, httpStatus);
  };

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = sessionObject as StripeCheckoutSession;
      if (event.type === "checkout.session.completed" && session.payment_status !== "paid") {
        // Async method (Pix) not yet confirmed; async_payment_succeeded
        // will carry the actual confirmation.
        return finish("recorded", "session_completed_unpaid");
      }
      const quoteId = session.metadata?.quote_id ?? session.client_reference_id ?? null;
      const paymentType = session.metadata?.payment_type ?? null;
      const intentId = paymentIntentIdOf(session);
      if (!quoteId || !paymentType || !intentId || session.amount_total === null) {
        return finish("rejected", "session_missing_registration_fields");
      }
      const methodHint = (session.payment_method_types ?? [])[0] ?? null;
      const result = await registerPaidPayment(supabase, {
        quoteId,
        paymentType,
        amountCents: session.amount_total,
        paymentIntentId: intentId,
        eventId: event.id,
        methodHint,
      });
      if (!result.ok) {
        return result.permanent
          ? finish("rejected", `register_failed:${result.code}`)
          : finish("received", `register_transient:${result.code}`, 500);
      }
      await markSessionStatus(supabase, session.id, "paid", intentId);
      return finish("processed", null);
    }

    if (event.type === "payment_intent.succeeded") {
      // Reconciliation backstop: if the session event was missed, the
      // PaymentIntent metadata still carries everything needed, and the
      // register RPC is idempotent per PaymentIntent.
      const intent = object as unknown as StripePaymentIntent;
      const quoteId = intent.metadata?.quote_id ?? null;
      const paymentType = intent.metadata?.payment_type ?? null;
      if (!quoteId || !paymentType || intent.amount === null) {
        return finish("recorded", "payment_intent_without_quote_metadata");
      }
      const result = await registerPaidPayment(supabase, {
        quoteId,
        paymentType,
        amountCents: intent.amount,
        paymentIntentId: intent.id,
        eventId: event.id,
        methodHint: null,
      });
      if (!result.ok) {
        return result.permanent
          ? finish("rejected", `register_failed:${result.code}`)
          : finish("received", `register_transient:${result.code}`, 500);
      }
      return finish("processed", null);
    }

    if (event.type === "checkout.session.async_payment_failed") {
      if (sessionId) await markSessionStatus(supabase, sessionId, "failed", paymentIntentId);
      return finish("processed", null);
    }

    if (event.type === "checkout.session.expired") {
      if (sessionId) await markSessionStatus(supabase, sessionId, "expired", paymentIntentId);
      return finish("processed", null);
    }

    // Refunds, cancellations and everything else: recorded for
    // reconciliation, never acted on automatically (design §4.1 / §8.4).
    return finish("recorded", null);
  } catch {
    return finish("received", "handler_error", 500);
  }
});
