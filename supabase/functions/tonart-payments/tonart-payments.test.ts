import { deepStrictEqual, strictEqual } from "node:assert";

let handler: (req: Request) => Promise<Response>;
Object.defineProperty(Deno, "serve", { value: (fn: typeof handler) => (handler = fn) });

const SESSION = "cs_test_abcdefghijk1";
const OLD = "cs_test_abcdefghijk0";
const QUOTE = "10000000-0000-4000-8000-000000000001";
type Call = { path: string; body: Record<string, unknown> };
let calls: Call[] = [];
let known: Record<string, string | null> = {};
let session: Record<string, unknown> = {};
let started: Record<string, unknown> = {};
let expireFails = false;
let hooks: unknown[] = [];
let isAdmin = true;
let plan: Record<string, unknown> | null = null;
let invoices: Array<Record<string, unknown>> = [];
let sub: Record<string, unknown> = {};
let target: Record<string, unknown> | null = null;
let left = 0;
let back: Record<string, unknown> = {};
let recent: Record<string, unknown[]> = {};

globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
  const req = new Request(input, init);
  const url = new URL(req.url);
  const text = await req.text();
  const body = text.startsWith("{") ? JSON.parse(text) : Object.fromEntries(new URLSearchParams(text));
  calls.push({ path: `${req.method} ${url.pathname}`, body });
  const reply = (value: unknown, status = 200) =>
    new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
  const name = url.pathname.split("/").pop()!;
  if (url.host === "banco.test") {
    if (name === "user") return reply({ id: "u1", aud: "authenticated" });
    if (name === "check_rate_limit") return reply(true);
    if (name === "is_tonecos_admin") return reply(isAdmin);
    if (name === "online_payment_known") return reply(known[String(body.p_session_id)] ?? null);
    if (name === "settle_online_payment") return reply("paid");
    if (name === "start_online_payment") return reply(started);
    if (name === "collection_plan_known") return reply(plan);
    if (name === "start_collection_payment") return reply(started);
    if (name === "settle_collection_charge") return reply(left);
    if (name === "collection_plan_for") return reply(target);
    if (name === "cancel_collection_plan") return reply(2);
    if (name === "online_payment_intent_known") return reply(body.p_payment_intent === "pi_1");
    return reply(null);
  }
  if (name === "expire") return expireFails ? reply({ error: { message: "x" } }, 400) : reply({});
  if (name === "invoices") return reply({ data: invoices });
  if (name === "subscriptions") return reply({ data: [] });
  if (name.startsWith("sub_")) return reply(sub);
  if (name === "configurations") return reply(req.method === "GET" ? { data: [] } : { id: "bpc_1" });
  if (["refunds", "disputes"].includes(name)) return reply({ data: recent[name] ?? [] });
  if (/\/(refunds|disputes)\//.test(url.pathname)) return reply(back);
  if (name === "account") return reply({ charges_enabled: false });
  if (name === "payment_method_configurations") return reply({ data: [{ is_default: true, pix: { available: false } }] });
  if (name === "webhook_endpoints") return req.method === "GET" ? reply({ data: hooks }) : reply({ id: "we_1" });
  return reply(session);
}) as typeof fetch;

for (const [name, value] of Object.entries({
  SUPABASE_URL: "https://banco.test", SUPABASE_SERVICE_ROLE_KEY: "x", SUPABASE_ANON_KEY: "a",
  SITE_URL: "https://loja.test", STRIPE_SECRET_KEY: "sk_test_abc",
})) Deno.env.set(name, value);
await import("./index.ts");

const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, "");
// HS256: o cliente do Supabase confere o token perguntando a /auth/v1/user.
const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: "u1", exp: 9999999999 })}.c2ln`;
const post = async (body: unknown, auth = true) => {
  calls = [];
  const response = await handler(new Request("https://f.test", {
    method: "POST", body: JSON.stringify(body),
    headers: auth ? { Authorization: `Bearer ${token}` } : {},
  }));
  return { status: response.status, body: await response.json() };
};
const did = (path: string) => calls.filter((call) => call.path.endsWith(path));
const event = (type: string, id = SESSION) => ({ object: "event", type, data: { object: { id, payment_status: "paid" } } });

Deno.test("aviso de sessão desconhecida não consulta a Stripe nem registra", async () => {
  known = {};
  deepStrictEqual((await post(event("checkout.session.completed"), false)).body, { received: true });
  strictEqual(calls.every((call) => call.path.includes("/rpc/")), true);
  strictEqual(did("settle_online_payment").length, 0);
});

Deno.test("aviso falso de pago não registra: vale o que a Stripe responde", async () => {
  known = { [SESSION]: "open" };
  session = { id: SESSION, status: "open", payment_status: "unpaid" };
  await post(event("checkout.session.completed"), false);
  strictEqual(did(`sessions/${SESSION}`).length, 1);
  strictEqual(did("settle_online_payment").length, 0);
});

Deno.test("pago de verdade registra com os valores da Stripe", async () => {
  session = { id: SESSION, status: "complete", payment_status: "paid", amount_total: 5249, currency: "brl", livemode: false, payment_intent: "pi_1" };
  await post(event("checkout.session.completed"), false);
  deepStrictEqual(did("settle_online_payment")[0].body, {
    p_session_id: SESSION, p_payment_intent: "pi_1", p_amount_cents: 5249, p_currency: "brl", p_livemode: false,
  });
});

Deno.test("Pix vencido fecha a cobrança", async () => {
  session = { id: SESSION, status: "complete", payment_status: "unpaid" };
  await post(event("checkout.session.async_payment_failed"), false);
  strictEqual(did("close_online_payment")[0].body.p_status, "failed");
});

const refundEvent = (object: Record<string, unknown>, type = "refund.updated") =>
  ({ object: "event", type, data: { object: { object: "refund", payment_intent: "pi_1", ...object } } });

Deno.test("devolução registra o que a Stripe responde, não o que o aviso diz", async () => {
  back = { id: "re_12345678", object: "refund", amount: 500, currency: "brl", status: "pending", payment_intent: "pi_1" };
  await post(refundEvent({ id: "re_12345678", amount: 999999, status: "succeeded" }), false);
  deepStrictEqual(did("register_stripe_refund")[0].body, {
    p_stripe_id: "re_12345678", p_kind: "refund", p_payment_intent: "pi_1", p_amount_cents: 500, p_currency: "brl", p_status: "pending",
  });
  back.status = "canceled";
  await post(refundEvent({ id: "re_12345678" }), false);
  strictEqual(did("register_stripe_refund")[0].body.p_status, "failed");
});

Deno.test("devolução de outro pagamento ou código estranho não consulta a Stripe", async () => {
  await post(refundEvent({ id: "re_12345678", payment_intent: "pi_2" }), false);
  strictEqual(calls.length, 1);
  await post(refundEvent({ id: "../charges/ch_1" }), false);
  strictEqual(calls.length, 0);
});

Deno.test("contestação só conta como devolvida quando a loja perde", async () => {
  for (const [status, expected] of [["needs_response", "pending"], ["won", "failed"], ["lost", "succeeded"]]) {
    back = { id: "du_12345678", object: "dispute", amount: 500, currency: "brl", status, payment_intent: "pi_1" };
    await post(refundEvent({ id: "du_12345678", object: "dispute" }, "charge.dispute.updated"), false);
    strictEqual(did("disputes/du_12345678").length, 1);
    strictEqual(did("register_stripe_refund")[0].body.p_status, expected);
  }
});

Deno.test("pagar exige login", async () => {
  strictEqual((await post({ action: "pay", quoteId: QUOTE, method: "card" }, false)).status, 401);
});

Deno.test("abre a página com o valor do banco e fecha a cobrança anterior", async () => {
  started = { id: "p1", url: null, type: "deposit", charged: 52.49, title: "Hulk", email: "c@t.co", previous: [OLD] };
  session = { id: SESSION, url: "https://checkout.stripe.com/x", expires_at: 2000000000 };
  // Valor vindo do navegador é ignorado.
  const { body } = await post({ action: "pay", quoteId: QUOTE, method: "card", amount: 1 });
  deepStrictEqual(body, { data: { url: "https://checkout.stripe.com/x" } });
  strictEqual(did(`${OLD}/expire`).length, 1);
  const created = did("checkout/sessions")[0].body;
  strictEqual(created["line_items[0][price_data][unit_amount]"], "5249");
  strictEqual(created["allowed_payment_method_types[0]"], "card");
  strictEqual(created["adaptive_pricing[enabled]"], "false");
  strictEqual(created.success_url, `https://loja.test/minha-conta/pedidos/${QUOTE}?pagamento={CHECKOUT_SESSION_ID}`);
  strictEqual(did("start_online_payment")[0].body.p_user_id, "u1");
  strictEqual(did("open_online_payment")[0].body.p_session_id, SESSION);
});

Deno.test("meio que a conta da Stripe não aceita não abre página vazia", async () => {
  session = { id: SESSION, url: "https://checkout.stripe.com/x", expires_at: 2000000000, payment_method_types: ["card"] };
  started = { ...started, previous: [] };
  const { status, body } = await post({ action: "pay", quoteId: QUOTE, method: "pix" });
  strictEqual(status, 409);
  strictEqual(body.error, "PAYMENT_METHOD_OFF");
  strictEqual(did("open_online_payment").length, 0);
  started = { ...started, previous: [OLD] };
});

Deno.test("Pix anterior ainda em andamento não abre outra cobrança", async () => {
  expireFails = true;
  known = { [OLD]: "open" };
  session = { id: OLD, status: "complete", payment_status: "unpaid" };
  const { status, body } = await post({ action: "pay", quoteId: QUOTE, method: "card" });
  strictEqual(status, 409);
  strictEqual(body.error, "PAYMENT_PENDING");
  strictEqual(did("checkout/sessions").length, 0);
  expireFails = false;
});

Deno.test("ligar cria o aviso uma vez só e entende que a chave é de teste", async () => {
  const { body } = await post({ action: "on" });
  deepStrictEqual(body.data, { mode: "test", card: true, pix: false, account: null });
  strictEqual(did("POST /v1/webhook_endpoints").length, 1);
  hooks = [{ id: "we_1", url: "https://banco.test/functions/v1/tonart-payments", status: "enabled" }];
  recent = { refunds: [{ id: "re_12345678", object: "refund", amount: 500, currency: "brl", status: "succeeded", payment_intent: "pi_1" }] };
  await post({ action: "on" });
  strictEqual(did("POST /v1/webhook_endpoints").length, 0);
  // Aviso antigo passa a receber devoluções, e as que já aconteceram entram.
  strictEqual(did("webhook_endpoints/we_1")[0].body["enabled_events[4]"], "refund.created");
  strictEqual(did("register_stripe_refund").length, 1);
});

Deno.test("quem não é da equipe não liga nem desliga", async () => {
  isAdmin = false;
  strictEqual((await post({ action: "off" })).status, 403);
  strictEqual(did("set_online_payment_mode").length, 0);
});

Deno.test("conta real ainda não liberada não liga", async () => {
  isAdmin = true;
  Deno.env.set("STRIPE_SECRET_KEY", "sk_live_abc");
  strictEqual((await post({ action: "on" })).body.error, "PAYMENT_CONFIRM_LIVE");
  strictEqual((await post({ action: "on", live: true })).body.error, "PAYMENT_ACCOUNT_NOT_READY");
  strictEqual(did("set_online_payment_mode").length, 0);
});

const COLLECTION = "20000000-0000-4000-8000-000000000002";
const paidInvoice = (id: string) => ({
  id, status: "paid", amount_paid: 28163, currency: "brl", livemode: true,
  payments: { data: [{ status: "paid", payment: { payment_intent: `pi_${id}` } }] },
});
const subscriptionEvent = (type: string, object: Record<string, unknown>) => ({ object: "event", type, data: { object } });

Deno.test("coleção mensal abre assinatura com a parcela do banco; Pix leva o valor autorizado", async () => {
  session = { id: SESSION, url: "https://checkout.stripe.com/y", expires_at: 2000000000 };
  started = { id: "c1", url: null, recurring: true, installments: 3, charged: 270, title: "Dragões", email: "c@t.co", previous: [] };
  await post({ action: "pay-collection", subscriptionId: COLLECTION, method: "pix", charged: 1 });
  const created = did("checkout/sessions")[0].body;
  strictEqual(created.mode, "subscription");
  strictEqual(created["line_items[0][price_data][unit_amount]"], "27000");
  strictEqual(created["line_items[0][price_data][recurring][interval]"], "month");
  strictEqual(created["payment_method_options[pix][mandate_options][amount]"], "27000");
  strictEqual("payment_method_options[pix][expires_after_seconds]" in created, false);
  strictEqual(did("start_collection_payment")[0].body.p_user_id, "u1");
  started = { ...started, recurring: false, installments: 1 };
  await post({ action: "pay-collection", subscriptionId: COLLECTION, method: "card" });
  strictEqual(did("checkout/sessions")[0].body.mode, "payment");
});

Deno.test("fatura paga registra com os dados da Stripe e só para quando não falta parcela", async () => {
  plan = { id: "c1", status: "active", recurring: true, stripeSubscription: "sub_12345678", left: 3 };
  sub = { status: "active", cancel_at_period_end: false };
  invoices = [paidInvoice("in_1")];
  left = 2;
  const event = subscriptionEvent("invoice.paid", { object: "invoice", amount_paid: 1, parent: { subscription_details: { subscription: "sub_12345678" } } });
  await post(event, false);
  deepStrictEqual(did("settle_collection_charge")[0].body, {
    p_plan_id: "c1", p_ref: "in_1", p_payment_intent: "pi_in_1", p_amount_cents: 28163, p_currency: "brl", p_livemode: true,
  });
  strictEqual(did("POST /v1/subscriptions/sub_12345678").length, 0);
  // Duas pagas, a última atrasada: não pode nascer uma quarta.
  invoices = [{ id: "in_3", status: "open", amount_paid: 0 }, paidInvoice("in_2"), paidInvoice("in_1")];
  left = 1;
  sub = { status: "past_due", cancel_at_period_end: false };
  await post(event, false);
  strictEqual(did("POST /v1/subscriptions/sub_12345678")[0].body.cancel_at_period_end, "true");
  strictEqual(did("set_collection_plan_state")[0].body.p_status, "late");
});

Deno.test("assinatura desconhecida não consulta a Stripe", async () => {
  plan = null;
  await post(subscriptionEvent("customer.subscription.deleted", { object: "subscription", id: "sub_12345678" }), false);
  strictEqual(calls.length, 1);
});

Deno.test("volta da assinatura liga a cobrança à coleção", async () => {
  known = {};
  plan = { id: "c1", status: "open", recurring: true, stripeSubscription: null, left: 3 };
  session = { id: SESSION, status: "complete", payment_status: "paid", subscription: "sub_12345678", customer: "cus_1" };
  sub = { status: "active", cancel_at_period_end: false };
  invoices = [paidInvoice("in_1")];
  left = 2;
  deepStrictEqual((await post({ action: "confirm", sessionId: SESSION })).body, { data: { status: "paid" } });
  strictEqual(did("bind_collection_plan")[0].body.p_stripe_customer, "cus_1");
  strictEqual(did("settle_collection_charge").length, 1);
});

Deno.test("cancelar para a Stripe antes de mexer nas peças; conta dos outros não", async () => {
  target = null;
  strictEqual((await post({ action: "cancel-collection", subscriptionId: COLLECTION })).status, 404);
  target = { left: 2, stripeSubscription: "sub_12345678", stripeCustomer: "cus_1", sessions: [] };
  invoices = [{ id: "in_3", status: "open", amount_paid: 0 }, paidInvoice("in_1")];
  deepStrictEqual((await post({ action: "cancel-collection", subscriptionId: COLLECTION })).body, { data: { removed: 2 } });
  const order = calls.map((call) => call.path);
  const at = (path: string) => order.findIndex((item) => item.endsWith(path));
  strictEqual(at("DELETE /v1/subscriptions/sub_12345678") >= 0, true);
  strictEqual(at("DELETE /v1/subscriptions/sub_12345678") < at("invoices/in_3/void"), true);
  strictEqual(at("invoices/in_3/void") < at("cancel_collection_plan"), true);
});
