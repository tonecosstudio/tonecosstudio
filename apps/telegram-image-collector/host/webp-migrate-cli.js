import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { Store } from "./store.js";
import { migrateDownloadedMediaToWebp } from "./webp-migration.js";

const PORT = Number(process.env.TG_COLLECTOR_PORT || 17640);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP_DATA = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "TelegramImageCollector");

async function assertHostStopped() {
  try {
    const response = await fetch("http://127.0.0.1:" + PORT + "/mcp/manifest", { signal: AbortSignal.timeout(1200) });
    if (response.ok) throw new Error("Pare o Telegram Image Collector antes de converter. O host ainda está ativo na porta " + PORT + ".");
  } catch (error) {
    if (error.message.includes("Pare o Telegram")) throw error;
    if (error.name !== "TimeoutError" && error.cause?.code !== "ECONNREFUSED" && error.code !== "ECONNREFUSED") {
      if (error.name === "AbortError" || error.name === "TimeoutError") throw new Error("Não foi possível confirmar que o host está parado; migração cancelada por segurança.");
    }
  }
}

function countUnconverted(store) {
  return Number(store.db.prepare("SELECT COUNT(*) AS count FROM media WHERE status='downloaded' AND (lower(file_path) NOT LIKE '%.webp' OR coalesce(mime_type,'')<>'image/webp' OR conversion_version IS NULL)").get().count);
}

async function main() {
  await assertHostStopped();
  if (!fs.existsSync(path.join(APP_DATA, "state.sqlite"))) throw new Error("Banco local não encontrado em " + APP_DATA + ".");
  const store = new Store(APP_DATA);
  try {
    const pendingBefore = countUnconverted(store);
    const totalDownloaded = Number(store.db.prepare("SELECT COUNT(*) AS count FROM media WHERE status='downloaded'").get().count);
    const root = path.resolve(store.getSetting("downloadRoot", path.join(os.homedir(), "Pictures", "Telegram Posts")));
    console.log("Iniciando migração WebP.");
    console.log("Itens baixados no ledger: " + totalDownloaded + "; pendentes de conversão: " + pendingBefore + ".");
    console.log("Pasta de origem: " + root);
    const result = await migrateDownloadedMediaToWebp(store, (level, message) => console.log("[" + level.toUpperCase() + "] " + message), { pageSize: 25 });
    const pendingAfter = countUnconverted(store);
    const final = { ...result, pending_unconverted: pendingAfter, downloaded_total: totalDownloaded, download_root: root };
    console.log(JSON.stringify(final, null, 2));
    if (!result.ok || pendingAfter > 0) process.exitCode = 1;
    return final;
  } finally {
    store.close();
  }
}

main().catch(error => {
  console.error(JSON.stringify({ ok: false, error: String(error.message || error) }, null, 2));
  process.exitCode = 1;
});