/**
 * Cópia diária do banco para o cofre fechado da Cloudflare (R2, `BACKUPS`).
 *
 * O banco chama com um código de uso único; aqui ele é trocado pela cópia, que
 * nunca volta na resposta. Chamar de fora, sem código válido, não faz nada.
 * Ver supabase/migrations/20270101180000_tonart_daily_backup.sql.
 */
import { STORE_SUPABASE } from "./store-env.mjs";

export const BACKUP_PATH = "/copia-diaria";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const PREFIX = "tonart/";
const KEEP_DAYS = 30;
const DAY_MS = 86_400_000;

const reply = (ok, status) => Response.json({ ok }, { status, headers: { "Cache-Control": "no-store" } });

function callDatabase(name, args) {
  const key = STORE_SUPABASE.VITE_SUPABASE_PUBLISHABLE_KEY;
  return fetch(`${STORE_SUPABASE.VITE_SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
}

/** Passados 30 dias, fica só a cópia do dia 1 de cada mês. */
export function isExpired(key, now) {
  const date = key.slice(PREFIX.length, PREFIX.length + 10);
  const age = now - Date.parse(date);
  return Number.isFinite(age) && age > KEEP_DAYS * DAY_MS && !date.endsWith("-01");
}

export async function handleDailyBackup(request, env, now = Date.now()) {
  if (request.method !== "POST") return reply(false, 405);
  if (!env.BACKUPS) return reply(false, 503);
  const body = await request.text();
  let token;
  try {
    token = body.length < 200 ? JSON.parse(body)?.token : undefined;
  } catch {
    /* corpo inválido cai na recusa abaixo */
  }
  if (typeof token !== "string" || !UUID.test(token)) return reply(false, 400);

  const taken = await callDatabase("take_daily_backup", { p_token: token });
  if (!taken.ok) return reply(false, 403);
  const text = await taken.text();
  // Resposta cortada no meio não pode virar "cópia guardada".
  if (!Array.isArray(JSON.parse(text)?.tables?.quotes)) return reply(false, 502);

  const packed = await new Response(
    new Blob([text]).stream().pipeThrough(new CompressionStream("gzip")),
  ).arrayBuffer();
  const key = `${PREFIX}${new Date(now).toISOString().slice(0, 10)}.json.gz`;
  await env.BACKUPS.put(key, packed, { httpMetadata: { contentType: "application/gzip" } });

  const { objects } = await env.BACKUPS.list({ prefix: PREFIX });
  const old = objects.map((object) => object.key).filter((name) => isExpired(name, now));
  if (old.length) await env.BACKUPS.delete(old);

  const finished = await callDatabase("finish_daily_backup", { p_token: token, p_bytes: packed.byteLength });
  return reply(finished.ok, finished.ok ? 200 : 502);
}
