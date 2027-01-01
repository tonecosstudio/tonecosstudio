/**
 * Loja na Cloudflare Pages. `/assets` e `/fonts` saem direto da rede dela, sem
 * gastar a cota de 100 mil pedidos por dia; o resto chega aqui:
 *
 * - `/catalogo-api/*`: catálogo e fotos, com as mesmas regras da Vercel;
 * - `/modelos/*`: página da peça e do personagem já com título e foto para o
 *   Google e para o link compartilhado;
 * - as outras telas: o mesmo `index.html`, como na Vercel. Endereço com cara de
 *   arquivo responde 404, senão uma versão antiga ficaria guardada como página;
 * - `/copia-diaria`: o banco pede para guardar a cópia do dia.
 *
 * As regras vivem nos módulos importados. Aqui fica só o encaixe.
 */
import vercel from "../vercel.json" with { type: "json" };
import { handleModelShellRequest, resolveModelShellConfig } from "../api/modelo-shell.js";
import { handleCharacterShellRequest, resolvePersonagemShellConfig } from "../api/personagem-shell.js";
import { onRequest as catalogRequest } from "../functions/catalogo-api/[[path]].js";
import { BACKUP_PATH, handleDailyBackup } from "./daily-backup.mjs";
import { headersFor } from "./site-headers.mjs";
import { STORE_CONTACT, STORE_SUPABASE } from "./store-env.mjs";

const OFFICIAL_HOST = new URL(STORE_CONTACT.VITE_WEBSITE_URL).hostname;

const SHELL_ROUTES = [
  [/^\/modelos\/personagem\/([^/]+)\/?$/, handleCharacterShellRequest, resolvePersonagemShellConfig],
  [/^\/modelos\/([^/]+)\/?$/, handleModelShellRequest, resolveModelShellConfig],
];

async function readShell(url, env) {
  const response = await env.ASSETS.fetch(new URL("/", url));
  if (!response.ok) throw new Error("shell_fetch_failed");
  return response.text();
}

async function shellResponse(request, url, env, match, handle, resolveConfig) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET" } });
  }
  const page = new URL(url.pathname, url);
  page.searchParams.set("slug", match[1]);
  return handle(new Request(page), {
    fetcher: fetch,
    config: resolveConfig(STORE_SUPABASE),
    readShell: () => readShell(url, env),
  });
}

async function route(request, url, env) {
  if (url.pathname === BACKUP_PATH) return handleDailyBackup(request, env);
  if (url.pathname.startsWith("/catalogo-api/")) return catalogRequest({ request, env });
  for (const [pattern, handle, resolveConfig] of SHELL_ROUTES) {
    const match = pattern.exec(url.pathname);
    if (match) return shellResponse(request, url, env, match, handle, resolveConfig);
  }
  if (url.pathname.includes(".")) {
    const file = await env.ASSETS.fetch(request);
    if (file.ok || file.status === 304) return file;
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(await readShell(url, env), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === `www.${OFFICIAL_HOST}`) {
      url.hostname = OFFICIAL_HOST;
      return Response.redirect(url.href, 308);
    }
    let response;
    try {
      response = await route(request, url, env);
    } catch {
      response = new Response("Site unavailable", { status: 502, headers: { "Cache-Control": "no-store" } });
    }
    const headers = new Headers(response.headers);
    headers.delete("Vercel-CDN-Cache-Control");
    // O catálogo já responde com política própria, mais fechada: não afrouxar.
    for (const [key, value] of headersFor(vercel.headers, url.pathname)) {
      if (!headers.has(key)) headers.set(key, value);
    }
    // O endereço `pages.dev` é cópia do oficial: fica fora do Google.
    if (url.hostname !== OFFICIAL_HOST) headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    return new Response(response.body, { status: response.status, headers });
  },
};
