import { useState } from "react";
import type { AccountView } from "@/services/account/tonart-account-view";
import { buildTrackingUrl } from "@/lib/tracking-links";
import { NovaHomeAccountStepper } from "./NovaHomeAccountStepper";

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("pt-BR");
}

/**
 * Pedidos e produção da Minha Conta.
 *
 * Exemplo: só o pedido de exemplo consta aqui. Conta real: cada
 * orçamento do cliente, com modelos, valores (só quando aprovados) e a
 * etapa de produção quando há linha na fila — sem etapa, sem valor e
 * sem prazo inventados.
 */
/**
 * Linha de rastreio de um pedido: com URL válida da transportadora
 * (`buildTrackingUrl`), o código vira link externo e ganha o botão de
 * copiar; sem URL (código fora do padrão aceito), fica o texto puro.
 */
function OrderTrackingLine({
  trackingCode,
  trackingCarrier,
}: {
  trackingCode: string;
  trackingCarrier: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const trackingUrl = buildTrackingUrl(trackingCode, trackingCarrier);

  if (!trackingUrl) {
    return (
      <p className="mt-2 text-[14px] leading-[1.5] text-[#7d735c]">
        Rastreio:{" "}
        {trackingCarrier
          ? `${trackingCarrier} · ${trackingCode}`
          : trackingCode}
      </p>
    );
  }

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(trackingCode);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] leading-[1.5] text-[#7d735c]">
      Rastreio: {trackingCarrier ? <span>{trackingCarrier} ·</span> : null}{" "}
      <a
        href={trackingUrl}
        target="_blank"
        rel="noreferrer"
        className="font-bold text-[#ffd94d] underline hover:text-[#f5b90d]"
      >
        {trackingCode}
      </a>
      <button
        type="button"
        onClick={copyCode}
        className="border border-[#3a2f14] px-2 py-0.5 text-[12px] font-bold uppercase tracking-[0.08em] text-[#f7f1de] hover:border-[#f5b90d] hover:text-[#ffd94d]"
      >
        {copied ? "Copiado" : "Copiar"}
      </button>
    </p>
  );
}

export function NovaHomeAccountOrders({ account }: { account: AccountView }) {
  if (account.orders.length === 0) {
    return (
      <p className="text-[15px] leading-[1.55] text-[#b3a888]">
        Nenhum pedido registrado nesta conta ainda.
      </p>
    );
  }
  return (
    <div className="grid gap-4">
      {account.orders.map((order) => (
        <article
          key={order.id}
          className="grid items-start gap-5 border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
        >
          <div>
            {order.image && (
              <img
                src={order.image}
                alt={order.imageAlt ?? ""}
                className="aspect-[3/2] w-full border-2 border-[#26200f] object-cover"
              />
            )}
            <p className="mt-4 text-[19px] font-bold uppercase tracking-[0.05em] text-[#f7f1de]">
              {order.title}
            </p>
            <p className="mt-1 inline-flex items-center border-2 border-[#f5b90d] bg-[rgba(245,185,13,0.12)] px-3 py-1 text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#ffd94d]">
              {order.statusLabel}
            </p>
            <p className="mt-3 text-[15px] leading-[1.55] text-[#b3a888]">
              {account.mode === "example"
                ? "Pedido de exemplo, sem valor ou prazo registrado no briefing. A etapa atual é provisória, a confirmar com o estúdio."
                : (order.detail ??
                  "Pedido da sua conta — valores e prazo aparecem quando confirmados no orçamento.")}
            </p>
            {formatDate(order.createdAt) && (
              <p className="mt-2 text-[14px] leading-[1.5] text-[#7d735c]">
                Pedido de {formatDate(order.createdAt)}
              </p>
            )}
            {order.trackingCode && (
              <OrderTrackingLine
                trackingCode={order.trackingCode}
                trackingCarrier={order.trackingCarrier}
              />
            )}
          </div>
          <div>
            <h3
              className="text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]"
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              ▸ Etapas da produção
            </h3>
            {order.currentStage ? (
              <NovaHomeAccountStepper currentStage={order.currentStage} />
            ) : (
              <p className="mt-3 text-[14.5px] leading-[1.55] text-[#b3a888]">
                Etapa a confirmar com o estúdio.
              </p>
            )}
          </div>
        </article>
      ))}
      {account.mode === "example" && (
        <p className="text-[14px] leading-[1.55] text-[#7d735c]">
          Nenhum outro pedido neste exemplo. Na conta real, cada pedido mostra
          aqui o seu andamento — da entrada à entrega.
        </p>
      )}
    </div>
  );
}
