/**
 * Comando de build da Cloudflare Pages: a loja, com as opções do repositório.
 * Elas valem sobre as do painel, que são do antigo catálogo de consulta.
 */
import { spawnSync } from "node:child_process";
import { STORE_CONTACT, STORE_LAUNCHED, STORE_MODE, STORE_OPEN, STORE_RELEASE, STORE_SUPABASE } from "../../cloudflare/store-env.mjs";

const release = STORE_LAUNCHED && process.env.CF_PAGES_BRANCH === "main" ? STORE_RELEASE : {};
const { status } = spawnSync("npm", ["run", "build"], {
  stdio: "inherit",
  env: { ...process.env, ...STORE_MODE, ...STORE_SUPABASE, ...STORE_CONTACT, ...STORE_OPEN, ...release },
});
process.exit(status ?? 1);
