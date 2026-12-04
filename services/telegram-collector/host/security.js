import { spawn } from "node:child_process";
import { Buffer } from "node:buffer";

function runPowerShell(script, input) {
  return new Promise((resolve, reject) => {
    if (process.platform !== "win32") {
      reject(new Error("A proteção DPAPI desta versão exige Windows."));
      return;
    }
    const child = spawn("powershell.exe", [
      "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script
    ], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });

    const stdout = [];
    let stderr = "";
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    };

    child.stdout.on("data", chunk => stdout.push(chunk));
    child.stderr.on("data", chunk => { stderr += chunk.toString("utf8"); });
    child.once("error", error => finish(new Error(`Não foi possível iniciar a proteção de credenciais do Windows: ${error.message}`)));
    child.once("close", code => {
      if (code !== 0) {
        finish(new Error("O Windows não conseguiu proteger ou abrir as credenciais. Nenhum segredo foi gravado em texto simples."));
        return;
      }
      finish(null, Buffer.concat(stdout).toString("utf8").trim());
    });

    const timer = setTimeout(() => {
      child.kill();
      finish(new Error("Tempo esgotado ao proteger as credenciais do Windows."));
    }, 15000);

    child.stdin.end(Buffer.from(input).toString("base64"), "utf8");
  });
}

export async function protect(text) {
  const script = [
    "Add-Type -AssemblyName System.Security",
    "$raw = [Console]::In.ReadToEnd()",
    "$bytes = [Convert]::FromBase64String($raw)",
    "$cipher = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)",
    "[Console]::Out.Write([Convert]::ToBase64String($cipher))"
  ].join("; ");
  const encrypted = await runPowerShell(script, Buffer.from(text, "utf8"));
  if (!encrypted) throw new Error("O Windows retornou um segredo protegido vazio.");
  return Buffer.from(encrypted, "base64");
}

export async function unprotect(cipher) {
  const script = [
    "Add-Type -AssemblyName System.Security",
    "$raw = [Console]::In.ReadToEnd()",
    "$bytes = [Convert]::FromBase64String($raw)",
    "$plain = [Security.Cryptography.ProtectedData]::Unprotect($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)",
    "[Console]::Out.Write([Convert]::ToBase64String($plain))"
  ].join("; ");
  const plainBase64 = await runPowerShell(script, Buffer.from(cipher));
  return Buffer.from(plainBase64, "base64").toString("utf8");
}
