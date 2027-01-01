// Cobrança das coleções. No mensal a Stripe cobra sozinha, no cartão ou por Pix
// Automático, mas quem conta as parcelas é o banco da loja: quando não falta
// mais nenhuma, a função manda parar no fim do mês já pago.

import { stripe, StripeError, stripeIsLive, type StripeSession } from "../_shared/stripe.ts";
import { PaymentError, rpc, siteUrl } from "./core.ts";

export type KnownPlan = {
  id: string;
  status: string;
  recurring: boolean;
  stripeSubscription: string | null;
  left: number;
};
type Invoice = {
  id: string;
  status: "draft" | "open" | "paid" | "void" | "uncollectible";
  amount_paid: number;
  currency: string;
  livemode: boolean;
  payments?: { data: Array<{ status: string; payment: { payment_intent?: string } }> };
};
const STATE: Record<string, string> = {
  active: "active",
  trialing: "active",
  past_due: "late",
  unpaid: "late",
  canceled: "canceled",
  incomplete_expired: "canceled",
};
const page = () => `${siteUrl()}/minha-conta/colecoes`;
const listInvoices = async (subscription: string) =>
  (await stripe<{ data: Invoice[] }>("GET", "invoices", { subscription, limit: 100, "expand[0]": "data.payments" })).data;

/** Deixa a loja igual à Stripe. Pode repetir à vontade. */
export async function syncPlan(plan: KnownPlan): Promise<void> {
  if (!plan.stripeSubscription) return;
  const path = `subscriptions/${plan.stripeSubscription}`;
  const subscription = await stripe<{ status: string; cancel_at_period_end: boolean }>("GET", path);
  const invoices = await listInvoices(plan.stripeSubscription);
  let left = plan.left;
  for (const invoice of [...invoices].reverse()) {
    if (invoice.status !== "paid" || invoice.amount_paid <= 0) continue;
    const paid = invoice.payments?.data.find((item) => item.status === "paid");
    left = await rpc<number>("settle_collection_charge", {
      p_plan_id: plan.id,
      p_ref: invoice.id,
      p_payment_intent: paid?.payment.payment_intent ?? null,
      p_amount_cents: invoice.amount_paid,
      p_currency: invoice.currency,
      p_livemode: invoice.livemode,
    });
  }
  // Parcela em aberto ainda vai entrar: conta como já cobrada.
  const charging = invoices.filter((invoice) => invoice.status === "open").length;
  const state = STATE[subscription.status];
  if (left <= charging && state !== "canceled" && !subscription.cancel_at_period_end) {
    await stripe("POST", path, { cancel_at_period_end: true });
  }
  if (state) await rpc("set_collection_plan_state", { p_plan_id: plan.id, p_status: state });
}

export async function settleCollectionSession(sessionId: string, plan: KnownPlan): Promise<string> {
  const session = await stripe<StripeSession>("GET", `checkout/sessions/${sessionId}`);
  if (session.status === "expired") {
    await rpc("close_collection_payment", { p_session_id: sessionId, p_status: "expired" });
    return "expired";
  }
  if (session.status !== "complete") return "open";
  if (plan.recurring) {
    if (!session.subscription) return "processing";
    await rpc("bind_collection_plan", {
      p_session_id: sessionId,
      p_stripe_subscription: session.subscription,
      p_stripe_customer: session.customer ?? null,
    });
    await syncPlan({ ...plan, stripeSubscription: session.subscription });
  } else if (session.payment_status === "paid") {
    await rpc("settle_collection_charge", {
      p_plan_id: plan.id,
      p_ref: session.id,
      p_payment_intent: session.payment_intent,
      p_amount_cents: session.amount_total,
      p_currency: session.currency,
      p_livemode: session.livemode,
    });
  }
  return session.payment_status === "paid" ? "paid" : "processing";
}

/** Fecha uma página de pagamento. Se ela já foi usada, registra e diz como ficou. */
async function closeSession(sessionId: string): Promise<string> {
  try {
    await stripe("POST", `checkout/sessions/${sessionId}/expire`);
    await rpc("close_collection_payment", { p_session_id: sessionId, p_status: "expired" });
    return "expired";
  } catch (cause) {
    if (!(cause instanceof StripeError)) throw cause;
    const plan = await rpc<KnownPlan | null>("collection_plan_known", { p_ref: sessionId });
    return plan ? await settleCollectionSession(sessionId, plan) : "expired";
  }
}

export async function payCollection(userId: string, subscriptionId: string, method: "card" | "pix") {
  const started = await rpc<{
    id: string | null;
    url: string | null;
    recurring: boolean;
    installments: number;
    charged: number;
    title: string;
    email: string | null;
    previous: string[];
  }>("start_collection_payment", {
    p_user_id: userId,
    p_subscription_id: subscriptionId,
    p_method: method,
    p_livemode: stripeIsLive(),
  });
  if (started.url) return { url: started.url };
  for (const previous of started.previous) {
    const status = await closeSession(previous);
    if (status === "paid") return { status };
    if (status === "processing") throw new PaymentError("PAYMENT_PENDING");
  }

  const cents = Math.round(started.charged * 100);
  const name = `${started.recurring ? "Parcela mensal da coleção" : "Coleção"} ${started.title}`;
  const label = `Coleção ${started.title} (assinatura ${subscriptionId.slice(0, 8)})`;
  const session = await stripe<StripeSession>("POST", "checkout/sessions", {
    mode: started.recurring ? "subscription" : "payment",
    locale: "pt-BR",
    "allowed_payment_method_types[0]": method,
    "line_items[0][quantity]": 1,
    "line_items[0][price_data][currency]": "brl",
    "line_items[0][price_data][unit_amount]": cents,
    "line_items[0][price_data][product_data][name]": name,
    "adaptive_pricing[enabled]": false,
    client_reference_id: subscriptionId,
    "metadata[collection_subscription]": subscriptionId,
    ...(started.email ? { customer_email: started.email } : {}),
    ...(started.recurring
      ? {
        "line_items[0][price_data][recurring][interval]": "month",
        "subscription_data[description]": label,
        "subscription_data[metadata][collection_subscription]": subscriptionId,
        "custom_text[submit][message]":
          `São ${started.installments} parcelas, uma por mês. A primeira é agora e a cobrança para sozinha na última.`,
        // No mensal a Stripe só aceita o valor e a frequência da autorização.
        ...(method === "pix"
          ? {
            "payment_method_options[pix][mandate_options][amount]": cents,
            "payment_method_options[pix][mandate_options][payment_schedule]": "monthly",
          }
          : {}),
      }
      : {
        "payment_intent_data[description]": label,
        ...(method === "pix" ? { "payment_method_options[pix][expires_after_seconds]": 1800 } : {}),
      }),
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    success_url: `${page()}?pagamento={CHECKOUT_SESSION_ID}`,
    cancel_url: page(),
  }, `tonart-colecao-${started.id}`);
  if (!session.url) throw new Error("Stripe session without url");
  if (session.payment_method_types && !session.payment_method_types.includes(method)) {
    throw new PaymentError("PAYMENT_METHOD_OFF");
  }
  await rpc("open_collection_payment", {
    p_id: started.id,
    p_session_id: session.id,
    p_url: session.url,
    p_expires_at: new Date(session.expires_at * 1000).toISOString(),
  });
  return { url: session.url };
}

type Target = { left: number; stripeSubscription: string | null; stripeCustomer: string | null; sessions: string[] };
const targetOf = async (actor: string, subscriptionId: string) => {
  const target = await rpc<Target | null>("collection_plan_for", { p_actor: actor, p_subscription_id: subscriptionId });
  if (!target) throw new PaymentError("PAYMENT_NOT_FOUND", 404);
  return target;
};

/** Primeiro a Stripe para de cobrar; só depois a loja tira as peças não pagas. */
export async function cancelCollection(actor: string, subscriptionId: string) {
  const target = await targetOf(actor, subscriptionId);
  for (const session of target.sessions) {
    if ((await closeSession(session)) !== "expired") throw new PaymentError("PAYMENT_PENDING");
  }
  const id = target.stripeSubscription;
  if (id) {
    const plan = await rpc<KnownPlan | null>("collection_plan_known", { p_ref: id });
    if (plan) await syncPlan(plan);
    const { status } = await stripe<{ status: string }>("GET", `subscriptions/${id}`);
    if (status !== "canceled") await stripe("DELETE", `subscriptions/${id}`);
    for (const invoice of await listInvoices(id)) {
      if (invoice.status !== "open") continue;
      // Pix já enviado ao banco não dá para anular: se entrar, a equipe é avisada.
      await stripe("POST", `invoices/${invoice.id}/void`).catch((cause) =>
        console.error("void invoice:", cause instanceof Error ? cause.message : cause)
      );
    }
  }
  return { removed: await rpc<number>("cancel_collection_plan", { p_actor: actor, p_subscription_id: subscriptionId }) };
}

/** Página da Stripe para trocar o cartão ou pagar a parcela que falhou. */
export async function planPortal(actor: string, subscriptionId: string) {
  const { stripeCustomer } = await targetOf(actor, subscriptionId);
  if (!stripeCustomer) throw new PaymentError("PAYMENT_NOT_FOUND", 404);
  const existing = await stripe<{ data: Array<{ id: string; metadata?: Record<string, string> }> }>(
    "GET",
    "billing_portal/configurations",
    { active: true, limit: 100 },
  );
  const configuration = existing.data.find((item) => item.metadata?.tonart === "colecoes") ??
    (await stripe<{ id: string }>("POST", "billing_portal/configurations", {
      "business_profile[headline]": "TONART Studio: pagamento da sua coleção",
      "features[payment_method_update][enabled]": true,
      "features[invoice_history][enabled]": true,
      // Cancelar é na conta da loja, que também cuida das peças.
      "features[subscription_cancel][enabled]": false,
      "metadata[tonart]": "colecoes",
    }));
  const session = await stripe<{ url: string }>("POST", "billing_portal/sessions", {
    customer: stripeCustomer,
    configuration: configuration.id,
    locale: "pt-BR",
    return_url: page(),
  });
  return { url: session.url };
}
