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
    if (name === "online_payment_intent_known") return reply(body.p_payment_intent === "pi_1");
    return reply(null);
  }
  if (name === "expire") return expireFails ? reply({ error: { message: "x" } }, 400) : reply({});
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
  strictEqual(calls.length, 1);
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
