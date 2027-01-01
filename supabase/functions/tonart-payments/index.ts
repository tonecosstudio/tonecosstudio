// Pagamento pelo site. Três portas:
// - cliente: abre a página de pagamento da Stripe e confere na volta;
// - Stripe: avisa que algo mudou. O aviso não vale nada sozinho: a função
//   pergunta à Stripe antes de registrar, então aviso falso não paga nem devolve nada;
// - equipe: liga e desliga.
// Valor, taxa e etapa vêm do banco. O navegador só diz qual pedido e qual meio.
// Coleções ficam em collections.ts.

import { getCorsHeaders, handleOptions } from "../_shared/cors.ts";
import { checkRateLimit, RATE_LIMITS } from "../_shared/rate-limit.ts";
import { stripe, StripeError, stripeIsLive, type StripeSession } from "../_shared/stripe.ts";
import { assertAdmin, errorToStatus, getClaims, getFunctionUrl } from "../_shared/supabase.ts";
import {
  cancelCollection,
  type KnownPlan,
  payCollection,
  planPortal,
  settleCollectionSession,
  syncPlan,
} from "./collections.ts";
import { PaymentError, rpc, siteUrl } from "./core.ts";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SESSION = /^cs_(test|live)_\w{10,200}$/;
const TYPE_NAME: Record<string, string> = { deposit: "Entrada", final: "Restante", full: "Pagamento" };
const EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "refund.created",
  "refund.updated",
  "refund.failed",
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
  "invoice.paid",
  "invoice.payment_failed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
];
const SUBSCRIPTION = /^sub_\w{8,200}$/;
const MONEY_BACK = /^(re|pyr|du|dp|pdu)_\w{8,200}$/;
type MoneyBack = {
  id: string;
  object: "refund" | "dispute";
  amount: number;
  currency: string;
  status: string;
  payment_intent: string | null;
};

/** Pergunta à Stripe como a sessão está e registra. Pode repetir à vontade. */
async function settle(sessionId: string): Promise<string> {
  const known = await rpc<string | null>("online_payment_known", { p_session_id: sessionId });
  if (known === null) {
    const plan = await rpc<KnownPlan | null>("collection_plan_known", { p_ref: sessionId });
    return plan ? await settleCollectionSession(sessionId, plan) : "unknown";
  }
  if (known === "paid" || known === "attention") return known;
  const session = await stripe<StripeSession>("GET", `checkout/sessions/${sessionId}`);
  if (session.payment_status === "paid") {
    return await rpc<string>("settle_online_payment", {
      p_session_id: session.id,
      p_payment_intent: session.payment_intent,
      p_amount_cents: session.amount_total,
      p_currency: session.currency,
      p_livemode: session.livemode,
    });
  }
  if (session.status === "expired") {
    await rpc("close_online_payment", { p_session_id: session.id, p_status: "expired" });
    return "expired";
  }
  return session.status === "complete" ? "processing" : "open";
}

async function pay(userId: string, quoteId: string, method: string): Promise<{ url: string } | { status: string }> {
  const started = await rpc<
    { id: string | null; url: string | null; type: string; charged: number; title: string; email: string | null; previous: string[] }
  >("start_online_payment", {
    p_user_id: userId,
    p_quote_id: quoteId,
    p_method: method,
    p_livemode: stripeIsLive(),
  });
  if (started.url) return { url: started.url };

  // Uma cobrança aberta por pedido: fecha a anterior antes de abrir outra.
  for (const previous of started.previous) {
    try {
      await stripe("POST", `checkout/sessions/${previous}/expire`);
      await rpc("close_online_payment", { p_session_id: previous, p_status: "expired" });
    } catch (cause) {
      if (!(cause instanceof StripeError)) throw cause;
      const status = await settle(previous);
      if (status === "paid" || status === "attention") return { status };
      if (status === "processing") throw new PaymentError("PAYMENT_PENDING");
    }
  }

  const page = `${siteUrl()}/minha-conta/pedidos/${quoteId}`;
  const name = `${TYPE_NAME[started.type]}: ${started.title}`;
  const session = await stripe<StripeSession>("POST", "checkout/sessions", {
    mode: "payment",
    locale: "pt-BR",
    "allowed_payment_method_types[0]": method,
    "line_items[0][quantity]": 1,
    "line_items[0][price_data][currency]": "brl",
    "line_items[0][price_data][unit_amount]": Math.round(started.charged * 100),
    "line_items[0][price_data][product_data][name]": name,
    // Sempre em reais: o valor pago tem que ser igual ao cobrado.
    "adaptive_pricing[enabled]": false,
    client_reference_id: quoteId,
    "metadata[quote_id]": quoteId,
    "payment_intent_data[description]": `${name} (pedido ${quoteId.slice(0, 8)})`,
    "payment_intent_data[metadata][quote_id]": quoteId,
    ...(started.email ? { customer_email: started.email } : {}),
    ...(method === "pix" ? { "payment_method_options[pix][expires_after_seconds]": 1800 } : {}),
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    success_url: `${page}?pagamento={CHECKOUT_SESSION_ID}`,
    cancel_url: page,
  }, `tonart-${started.id}`);
  if (!session.url) throw new Error("Stripe session without url");
  // A Stripe tira em silêncio o meio que a conta não aceita, e a página abriria vazia.
  if (session.payment_method_types && !session.payment_method_types.includes(method)) {
    throw new PaymentError("PAYMENT_METHOD_OFF");
  }
  await rpc("open_online_payment", {
    p_id: started.id,
    p_session_id: session.id,
    p_url: session.url,
    p_expires_at: new Date(session.expires_at * 1000).toISOString(),
  });
  return { url: session.url };
}

/** Devolução ou contestação: pergunta à Stripe como está e registra no pedido. */
async function recordMoneyBack(item: MoneyBack): Promise<string> {
  const outcome = item.object === "refund"
    ? { succeeded: "succeeded", failed: "failed", canceled: "failed" }[item.status]
    // Aviso prévio do banco não tira dinheiro; só a derrota tira.
    : { lost: "succeeded", won: "failed", warning_closed: "failed", prevented: "failed" }[item.status];
  return await rpc<string>("register_stripe_refund", {
    p_stripe_id: item.id,
    p_kind: item.object,
    p_payment_intent: item.payment_intent,
    p_amount_cents: item.amount,
    p_currency: item.currency,
    p_status: outcome ?? "pending",
  });
}

/** Fatura ou assinatura mudou: confere a coleção inteira na Stripe. */
async function syncSubscription(event: Record<string, unknown>) {
  const parent = event.parent as { subscription_details?: { subscription?: unknown } } | null | undefined;
  const id = event.object === "subscription" ? event.id : parent?.subscription_details?.subscription;
  if (typeof id !== "string" || !SUBSCRIPTION.test(id)) return;
  const plan = await rpc<KnownPlan | null>("collection_plan_known", { p_ref: id });
  if (plan) await syncPlan(plan);
}

async function syncMoneyBack(event: Record<string, unknown>) {
  const { id, payment_intent: intent } = event;
  if (typeof id !== "string" || !MONEY_BACK.test(id) || typeof intent !== "string") return;
  if (!(await rpc<boolean>("online_payment_intent_known", { p_payment_intent: intent }))) return;
  const path = event.object === "dispute" ? "disputes" : "refunds";
  await recordMoneyBack(await stripe<MoneyBack>("GET", `${path}/${id}`));
}

/** Liga conferindo a conta, os meios disponíveis e o aviso automático. */
async function turnOn(userId: string, acceptLive: boolean) {
  const live = stripeIsLive();
  if (live && !acceptLive) throw new PaymentError("PAYMENT_CONFIRM_LIVE");
  const account = await stripe<{ charges_enabled: boolean; settings?: { dashboard?: { display_name?: string } } }>("GET", "account");
  if (live && !account.charges_enabled) throw new PaymentError("PAYMENT_ACCOUNT_NOT_READY");
  const configs = await stripe<{ data: Array<{ is_default: boolean; pix?: { available: boolean } }> }>(
    "GET",
    "payment_method_configurations",
    { limit: 20 },
  );
  const pix = configs.data.some((config) => config.is_default && config.pix?.available === true);
  const url = getFunctionUrl("tonart-payments");
  const hooks = await stripe<{ data: Array<{ id: string; url: string; status: string }> }>("GET", "webhook_endpoints", { limit: 100 });
  const hook = hooks.data.find((item) => item.url === url && item.status === "enabled");
  await stripe("POST", hook ? `webhook_endpoints/${hook.id}` : "webhook_endpoints", {
    url,
    description: "Pedidos da TONART Studio",
    ...Object.fromEntries(EVENTS.map((event, index) => [`enabled_events[${index}]`, event])),
  });
  // Recupera o que aconteceu enquanto o aviso não existia ou falhou.
  for (const path of ["refunds", "disputes"]) {
    const recent = await stripe<{ data: MoneyBack[] }>("GET", path, { limit: 100 });
    for (const item of recent.data.reverse()) await recordMoneyBack(item);
  }
  const plans = await stripe<{ data: Array<Record<string, unknown>> }>("GET", "subscriptions", { limit: 100, status: "all" });
  for (const item of plans.data) await syncSubscription({ ...item, object: "subscription" });
  const mode = live ? "live" : "test";
  await rpc("set_online_payment_mode", { p_mode: mode, p_card: true, p_pix: pix, p_user_id: userId });
  return { mode, card: true, pix, account: account.settings?.dashboard?.display_name ?? null };
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 262_144) return json({ error: "Payload too large" }, 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw) ?? {};
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    if (body.object === "event") {
      const object = (body.data as { object?: Record<string, unknown> } | undefined)?.object ?? {};
      const id = object.id;
      if (EVENTS.includes(String(body.type)) && !String(body.type).startsWith("checkout.")) {
        await (/^(invoice|customer)\./.test(String(body.type)) ? syncSubscription(object) : syncMoneyBack(object));
        return json({ received: true });
      }
      if (!EVENTS.includes(String(body.type)) || typeof id !== "string" || !SESSION.test(id)) {
        return json({ received: true });
      }
      const status = await settle(id);
      if (body.type === "checkout.session.async_payment_failed" && status === "processing") {
        await rpc("close_online_payment", { p_session_id: id, p_status: "failed" });
      }
      return json({ received: true });
    }

    if (body.action === "on" || body.action === "off") {
      const { userId } = await assertAdmin(req);
      const limited = await checkRateLimit(req, "tonart-payments-admin", RATE_LIMITS.ADMIN, userId);
      if (limited) return limited;
      if (body.action === "on") return json({ data: await turnOn(userId, body.live === true) });
      await rpc("set_online_payment_mode", { p_mode: "off", p_card: false, p_pix: false, p_user_id: userId });
      return json({ data: { mode: "off", card: false, pix: false, account: null } });
    }

    const { claims } = await getClaims(req);
    const userId = String(claims.sub);
    const limited = await checkRateLimit(req, "tonart-payments", RATE_LIMITS.PURCHASE, userId);
    if (limited) return limited;
    if (
      body.action === "pay" && UUID.test(String(body.quoteId)) &&
      (body.method === "card" || body.method === "pix")
    ) {
      return json({ data: await pay(userId, String(body.quoteId), body.method) });
    }
    const collection = String(body.subscriptionId);
    if (UUID.test(collection)) {
      if (body.action === "pay-collection" && (body.method === "card" || body.method === "pix")) {
        return json({ data: await payCollection(userId, collection, body.method) });
      }
      if (body.action === "cancel-collection") return json({ data: await cancelCollection(userId, collection) });
      if (body.action === "collection-portal") return json({ data: await planPortal(userId, collection) });
    }
    if (body.action === "confirm" && SESSION.test(String(body.sessionId))) {
      return json({ data: { status: await settle(String(body.sessionId)) } });
    }
    return json({ error: "Invalid request" }, 400);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (cause instanceof PaymentError) return json({ error: message }, cause.status);
    console.error("tonart-payments:", message);
    if (cause instanceof StripeError) {
      return json({ error: message.startsWith("STRIPE_KEY") ? message : "STRIPE_UNAVAILABLE" }, 502);
    }
    const status = errorToStatus(message);
    return json({ error: status === 500 ? "PAYMENT_FAILED" : message }, status);
  }
});
