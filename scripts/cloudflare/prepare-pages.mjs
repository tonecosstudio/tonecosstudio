/**
 * Último passo do build, só na Cloudflare Pages (`CF_PAGES`): os mesmos
 * cabeçalhos da Vercel, o que sai direto como arquivo e a página de erro. Sem
 * `404.html`, a Pages entregaria a página inicial no lugar de arquivo que não
 * existe.
 */
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { headersFile } from "../../cloudflare/site-headers.mjs";

if (process.env.CF_PAGES) {
  const dist = new URL("../../dist/", import.meta.url);
  const { headers } = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
  writeFileSync(new URL("_headers", dist), headersFile(headers));
  // `/home-rank/...` também é endereço antigo de páginas: ali saem direto só as
  // fotos, uma a uma (a Cloudflare aceita até 100 regras).
  const photos = readdirSync(new URL("home-rank/", dist)).map((name) => `/home-rank/${name}`);
  const exclude = ["/assets/*", "/fonts/*", ...photos].slice(0, 99);
  writeFileSync(new URL("_routes.json", dist), JSON.stringify({ version: 1, include: ["/*"], exclude }));
  copyFileSync(new URL("index.html", dist), new URL("404.html", dist));
  console.log(`Cloudflare Pages: ${headers.length} regras de cabeçalho`);
}
