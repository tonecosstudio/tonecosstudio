import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  Coins,
  Layers,
  Library,
  Package,
  X,
  type LucideIcon,
} from "lucide-react";
import { legacyTarget } from "@/config/rank-routes";
import { useNoticeActions, useNotices } from "@/hooks/useNotices";
import { formatDate, LoadError } from "./parts";

const ICONS: ReadonlyArray<[string, LucideIcon]> = [
  ["collector", Library],
  ["collection", Layers],
  ["coin", Coins],
  ["order", Package],
  ["quote", Package],
  ["payment", Package],
];
const iconOf = (type: string) =>
  ICONS.find(([start]) => type.startsWith(start))?.[1] ?? Bell;

/** "há 3 horas", "ontem"; depois de uma semana, a data. */
export function when(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return minutes < 2 ? "agora" : `há ${minutes} minutos`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "há 1 hora" : `há ${hours} horas`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "ontem" : days < 7 ? `há ${days} dias` : formatDate(iso);
}

/** Só caminhos do próprio site viram link; os antigos vão para o atual. */
export const safePath = (url: string | undefined) =>
  url && /^\/(?![/\\])/.test(url) ? (legacyTarget(url) ?? url) : null;

export function NoticesPanel() {
  const notices = useNotices();
  const actions = useNoticeActions();
  const [only, setOnly] = useState<"all" | "unread">("all");
  if (notices.isError)
    return (
      <LoadError
        what="Sua lista de avisos"
        retry={() => void notices.refetch()}
      />
    );
  if (!notices.data)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando avisos"
      />
    );
  if (notices.data.length === 0) {
    return (
      <div className="hr-empty">
        <p>
          Nenhum aviso por enquanto. Quando seu pedido mudar de etapa ou uma
          coleção que você espera abrir, contamos aqui.
        </p>
      </div>
    );
  }
  const list = notices.data.filter((item) => only === "all" || !item.is_read);
  return (
    <>
      <div className="ac-notice-bar">
        <div className="hr-chips" role="group" aria-label="Filtrar avisos">
          <button
            type="button"
            aria-pressed={only === "all"}
            onClick={() => setOnly("all")}
          >
            Todos
          </button>
          <button
            type="button"
            aria-pressed={only === "unread"}
            onClick={() => setOnly("unread")}
          >
            Não lidos{notices.unread > 0 ? ` (${notices.unread})` : ""}
          </button>
        </div>
        {notices.unread > 0 && (
          <button
            type="button"
            className="hr-link"
            disabled={actions.busy}
            onClick={() => actions.read()}
          >
            Marcar todos como lidos
          </button>
        )}
      </div>
      {actions.failed && (
        <p className="hr-error" role="alert">
          Não deu para salvar agora. Tente de novo.
        </p>
      )}
      {list.length === 0 ? (
        <p className="hr-note">Você já leu tudo.</p>
      ) : (
        <ul className="ac-notices">
          {list.map((item) => {
            const Icon = iconOf(item.type);
            const path = safePath(item.action_url);
            const body = (
              <>
                <strong>{item.title}</strong>
                {item.message && <span>{item.message}</span>}
                <time dateTime={item.created_at}>{when(item.created_at)}</time>
              </>
            );
            return (
              <li key={item.id} data-new={!item.is_read}>
                <i aria-hidden="true">
                  <Icon size={22} />
                </i>
                {path ? (
                  <Link
                    to={path}
                    onClick={() => !item.is_read && actions.read(item.id)}
                  >
                    {!item.is_read && <span className="sr-only">Novo: </span>}
                    {body}
                  </Link>
                ) : (
                  <div>
                    {!item.is_read && <span className="sr-only">Novo: </span>}
                    {body}
                  </div>
                )}
                {!item.is_read && !path && (
                  <button
                    type="button"
                    className="hr-link"
                    onClick={() => actions.read(item.id)}
                  >
                    Marcar como lido
                  </button>
                )}
                <button
                  type="button"
                  className="ac-notice-x"
                  title="Apagar aviso"
                  aria-label={`Apagar aviso: ${item.title}`}
                  disabled={actions.busy}
                  onClick={() => actions.remove(item.id)}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
