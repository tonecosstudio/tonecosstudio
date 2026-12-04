import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomBytes, createHash } from "node:crypto";
import { protect, unprotect } from "./security.js";

const appData = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
  "TelegramImageCollector"
);
const secretFile = path.join(appData, "secrets.dpapi");

async function readSecrets() {
  if (!fs.existsSync(secretFile)) return {};
  const raw = await unprotect(fs.readFileSync(secretFile));
  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Arquivo de credenciais inválido.");
  }
  return value;
}

async function main() {
  if (process.platform !== "win32") {
    throw new Error("O provisionamento da identidade exige Windows e DPAPI.");
  }

  fs.mkdirSync(appData, { recursive: true });
  const secrets = await readSecrets();
  let token = secrets.collectorMachineToken;

  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    token = randomBytes(32).toString("base64url");
    const next = { ...secrets, collectorMachineToken: token };
    const encrypted = await protect(JSON.stringify(next));
    const temporary = secretFile + ".provisioning";
    fs.writeFileSync(temporary, encrypted, { mode: 0o600 });
    fs.renameSync(temporary, secretFile);
  }

  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const expiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();

  // Never print or persist the clear machine token outside the DPAPI vault.
  process.stdout.write(JSON.stringify({
    label: os.hostname() + " / TONART Telegram Collector",
    token_hash: tokenHash,
    scopes: ["sync", "restore", "read", "curate"],
    expires_at: expiresAt,
    stored_in_dpapi: true
  }) + "\n");
}

main().catch(error => {
  process.stderr.write(String(error?.message || error) + "\n");
  process.exitCode = 1;
});
