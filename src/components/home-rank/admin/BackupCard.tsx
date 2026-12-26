import { useState } from "react";
import {
  backupFileName,
  loadAdminBackup,
} from "@/services/admin/backup/admin-backup-service";
import { isDeskExample } from "@/services/admin/desk/example-mode";
import { formatDate } from "../account/parts";
import { Fail } from "./parts";

const LAST_KEY = "tonart:last-backup";

function readLast() {
  try {
    return localStorage.getItem(LAST_KEY);
  } catch {
    return null;
  }
}

/** Baixa pedidos, clientes e regras num arquivo. */
export function BackupCard() {
  const [last, setLast] = useState(readLast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const download = async () => {
    setBusy(true);
    setError("");
    try {
      const backup = await loadAdminBackup();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = backupFileName(backup.generated_at);
      link.click();
      URL.revokeObjectURL(url);
      try {
        localStorage.setItem(LAST_KEY, backup.generated_at);
      } catch {
        /* sem armazenamento, só não lembra a data */
      }
      setLast(backup.generated_at);
    } catch {
      setError("Não deu para gerar a cópia agora. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="hr-panel">
      <p>
        Pedidos, clientes, Coins e regras num arquivo. Baixe uma vez por semana
        e guarde em lugar seguro, porque ele tem dados dos clientes. Fotos e
        comprovantes não vão junto.
      </p>
      {last && (
        <p className="hr-note">
          Última cópia neste aparelho: {formatDate(last)}.
        </p>
      )}
      <Fail text={error} />
      <button
        type="button"
        className="hr-button ad-start"
        disabled={busy || isDeskExample()}
        onClick={download}
      >
        {busy ? "Preparando…" : "Baixar cópia"}
      </button>
    </div>
  );
}
