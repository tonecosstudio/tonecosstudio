import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { headersFile, headersFor } from "../../cloudflare/site-headers.mjs";
import worker from "../../cloudflare/site-worker.mjs";

const { headers: rules } = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
const SHELL = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const env = {
  ASSETS: {
    fetch: async (request) =>
      new URL(request.url ?? request).pathname === "/"
        ? new Response(SHELL, { headers: { "content-type": "text/html" } })
        : new Response("not found", { status: 404 }),
  },
  CATALOG_WORKER: {
    fetch: async () => new Response("img", { headers: { "content-type": "image/webp", "cache-control": "public, max-age=86400" } }),
  },
};
// O teste roda na montagem do site: nunca consulta o banco da loja.
globalThis.fetch = async (_url, { body }) => Response.json(JSON.parse(body).p_slug === "pain" ? { slug: "pain", name: "Pain" } : null);
const get = (path, init) => worker.fetch(new Request(`https://tonartstudio.com.br${path}`, init), env);

test("toda página leva a proteção e as particulares ficam fora do Google", async () => {
  for (const path of ["/login", "/minha-conta/pedidos/abc", "/colecoes/akatsuki", "/modelos/pain"]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-security-policy"), /default-src 'self'/, path);
    assert.equal(response.headers.get("x-frame-options"), "DENY", path);
  }
  assert.match((await get("/minha-conta/pedidos/abc")).headers.get("x-robots-tag"), /noindex/);
  assert.equal((await get("/colecoes/akatsuki")).headers.get("x-robots-tag"), null);
});

test("arquivo que não existe mais responde 404 e não fica guardado", async () => {
  const response = await get("/assets/RankAccountPage-antigo.js");
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("fotos vêm do catálogo, com a política própria mais fechada", async () => {
  const response = await get("/catalogo-api/media/h/aa/aaa/card.webp");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-security-policy"), "sandbox");
  assert.equal((await get("/catalogo-api/api/segredo")).status, 404);
  assert.equal((await get("/catalogo-api/api/catalog", { method: "POST" })).status, 405);
});

test("endereço de peça inválido responde 404 e nada além de leitura passa", async () => {
  assert.match(await (await get("/modelos/pain")).text(), /<title>Pain/);
  assert.equal((await get("/modelos/nao-existe")).status, 404);
  assert.equal((await get("/modelos/Endereco%20Ruim")).status, 404);
  assert.equal((await get("/modelos/pain", { method: "POST" })).status, 405);
  assert.equal((await get("/modelos/%E0%A4%A")).status, 404);
});

test("o arquivo da Cloudflare cobre as mesmas regras da Vercel", () => {
  const file = headersFile(rules);
  assert.ok(!/\(|:path/.test(file.split("\n").filter((line) => line.startsWith("/")).join("\n")));
  assert.equal(file.split("\n").filter((line) => line.startsWith("/")).length, rules.length);
  assert.deepEqual(
    headersFor(rules, "/assets/x.js").find(([key]) => key === "Cache-Control"),
    ["Cache-Control", "public, max-age=31536000, immutable"],
  );
});

test("www leva ao endereço oficial e a cópia em pages.dev fica fora do Google", async () => {
  const moved = await worker.fetch(new Request("https://www.tonartstudio.com.br/modelos/pain?de=insta"), env);
  assert.equal(moved.status, 308);
  assert.equal(moved.headers.get("location"), "https://tonartstudio.com.br/modelos/pain?de=insta");
  const copy = await worker.fetch(new Request("https://tonecosstudio.pages.dev/colecoes"), env);
  assert.match(copy.headers.get("x-robots-tag"), /noindex/);
});
