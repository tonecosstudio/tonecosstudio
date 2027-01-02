/** Cloudflare Pages: tudo que não é arquivo de `/assets` ou `/fonts` passa aqui. */
import site from "../cloudflare/site-worker.mjs";

export const onRequest = ({ request, env }) => site.fetch(request, env);
