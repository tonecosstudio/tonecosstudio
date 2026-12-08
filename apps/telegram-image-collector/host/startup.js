import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function startupTask(mode) {
  const script = path.join(ROOT, "host", "startup-task.ps1");
  return new Promise((resolve, reject) => {
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Mode", mode, "-ProjectRoot", ROOT],
      { cwd: ROOT, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }
    );
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(Object.assign(new Error("Gerenciar a tarefa de inicialização excedeu 60 segundos."), {
        code: "startup_task_timeout"
      }));
    }, 60000);

    child.stdout.on("data", chunk => { stdout = (stdout + chunk.toString("utf8")).slice(-16000); });
    child.stderr.on("data", chunk => { stderr = (stderr + chunk.toString("utf8")).slice(-16000); });
    child.once("error", error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(Object.assign(new Error(error.message), { code: "startup_task_execution_failed" }));
    });
    child.once("close", code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      let payload;
      try {
        payload = JSON.parse(stdout.trim().split(/\\r?\\n/).at(-1) || "{}");
      } catch {
        reject(Object.assign(new Error((stderr || stdout || "Resposta inválida da tarefa agendada.").slice(0, 500)), {
          code: "startup_task_invalid_response"
        }));
        return;
      }
      if (code !== 0 || payload.ok !== true) {
        reject(Object.assign(new Error(payload.error || (stderr || "Falha na tarefa agendada.").slice(0, 500)), {
          code: "startup_task_failed",
          status: code
        }));
        return;
      }
      resolve(payload);
    });
  });
}
