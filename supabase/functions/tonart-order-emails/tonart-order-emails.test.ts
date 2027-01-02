import { deepStrictEqual, strictEqual } from "node:assert";

let handler: (req: Request) => Promise<Response>;
Object.defineProperty(Deno, "serve", {
  value: (fn: typeof handler) => (handler = fn),
});

const calls: Array<{
  url: string;
  body: Record<string, unknown>;
  key: string | null;
}> = [];
globalThis.fetch = (async (
  input: Request | URL | string,
  init?: RequestInit,
) => {
  const req = new Request(input, init);
  const body = JSON.parse(await req.text());
  calls.push({
    url: new URL(req.url).pathname,
    body,
    key: req.headers.get("Idempotency-Key"),
  });
  const reply = (value: unknown, status = 200) =>
    new Response(JSON.stringify(value), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  if (req.url.endsWith("claim_order_emails")) {
    return reply(
      ["ok@t.co", "falha@t.co"].map((recipient_email, i) => ({
        id: `id-${i}`,
        recipient_email,
        title: "Seu orçamento chegou",
        message: "R$ 300",
        path: "/minha-conta/pedidos/1",
        button: "Ver",
        details: i
          ? null
          : { replyTo: "cliente@t.co", rows: [["Cliente", "Ana"]] },
      })),
    );
  }
  if (req.url.endsWith("/emails"))
    return body.to === "ok@t.co"
      ? reply({ id: "resend-1" })
      : reply({ message: "não" }, 422);
  return reply(null);
}) as typeof fetch;

for (const [name, value] of Object.entries({
  SUPABASE_URL: "https://banco.test",
  SUPABASE_SERVICE_ROLE_KEY: "x",
  SITE_URL: "https://loja.test",
  EMAIL_FROM: "contato@loja.test",
  EMAIL_FROM_NAME: "Tonart",
}))
  Deno.env.set(name, value);
await import("./index.ts");
const post = () => handler(new Request("https://f.test", { method: "POST" }));

Deno.test("sem a chave, não tira nada da fila", async () => {
  Deno.env.delete("EMAIL_API_KEY");
  strictEqual((await post()).status, 500);
  strictEqual(calls.length, 0);
});

Deno.test(
  "envia cada aviso e registra o que falhou sem parar os outros",
  async () => {
    Deno.env.set("EMAIL_API_KEY", "chave");
    deepStrictEqual(await (await post()).json(), { ok: true, sent: 1 });
    const [first] = calls.filter((call) => call.url === "/emails");
    strictEqual(first.key, "id-0");
    strictEqual(first.body.from, "Tonart <contato@loja.test>");
    strictEqual(
      String(first.body.html).includes(
        "https://loja.test/minha-conta/pedidos/1",
      ),
      true,
    );
    strictEqual(String(first.body.html).includes("Ana"), true);
    deepStrictEqual(
      calls
        .filter((call) => call.url === "/emails")
        .map((call) => call.body.reply_to),
      ["cliente@t.co", "tonecosstudio@gmail.com"],
    );
    const results = calls
      .filter((call) => call.url.endsWith("finish_order_email"))
      .map((call) => call.body);
    deepStrictEqual(results[0], {
      p_id: "id-0",
      p_provider_message_id: "resend-1",
    });
    strictEqual(
      String(results[1].p_error).startsWith("Resend API error"),
      true,
    );
  },
);
