import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { homeRankAdminOrderPath } from "@/config/routes";
import { isDeskExample } from "@/services/admin/desk/example-mode";
import {
  loadOnlineSettings,
  onlinePaymentErrorText,
  turnOnlinePayments,
  type OnlineSettings,
} from "@/services/payments/online-payment-service";
import { formatDate, LoadError } from "../account/parts";
import { formatMoney } from "../ranks";
import { Fail } from "./parts";

const EXAMPLE: OnlineSettings = {
  mode: "live",
  card: true,
  pix: true,
  cardRate: true,
  payments: [
    {
      id: "exemplo",
      quoteId: "exemplo",
      type: "deposit",
      method: "pix",
      charged: 50,
      status: "paid",
      test: false,
      problem: null,
      createdAt: "2026-12-20T15:00:00Z",
      title: "Peça de exemplo",
    },
  ],
};
const MODE = {
  off: [
    "Desligado",
    "Os clientes pagam pela sua chave Pix e enviam comprovante.",
  ],
  test: [
    "Em teste",
    "Só a equipe vê os botões de pagar, e nenhum valor é cobrado de verdade.",
  ],
  live: [
    "Ligado",
    "Os clientes pagam pelo site, e o pedido avança sozinho quando o dinheiro é confirmado.",
  ],
} as const;
const TYPE = { deposit: "Entrada", final: "Restante", full: "Integral" };

export const useOnlineSettings = () =>
  useQuery({
    queryKey: ["online-payments"],
    queryFn: () => (isDeskExample() ? EXAMPLE : loadOnlineSettings()),
  });

/** Liga e desliga o pagamento pelo site e mostra o que entrou por ele. */
export function OnlinePayments() {
  const queryClient = useQueryClient();
  const { data, isPending, isError, refetch } = useOnlineSettings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [askLive, setAskLive] = useState(false);
  if (isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando pagamento"
      />
    );
  if (isError)
    return (
      <LoadError what="O pagamento pelo site" retry={() => void refetch()} />
    );
  const change = async (on: boolean, live = false) => {
    if (isDeskExample()) return;
    setBusy(true);
    setError("");
    setAskLive(false);
    try {
      await turnOnlinePayments(on, live);
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ["desk-orders"] }),
      ]);
    } catch (reason) {
      if (reason instanceof Error && reason.message === "PAYMENT_CONFIRM_LIVE")
        setAskLive(true);
      else setError(onlinePaymentErrorText(reason));
    } finally {
      setBusy(false);
    }
  };
  const [title, text] = MODE[data.mode];
  return (
    <div className="hr-panel ad-act">
      <h3>{title}</h3>
      <p>{text}</p>
      {data.mode !== "off" && (
        <p className="hr-note">
          {data.pix
            ? "Aceita Pix e cartão à vista."
            : "Aceita cartão à vista. O Pix ainda não está liberado na conta da Stripe."}
        </p>
      )}
      <Fail text={error} />
      {askLive ? (
        <div
          className="ad-confirm"
          role="group"
          aria-label="Confirmar cobrança real"
        >
          <p>
            A chave colada cobra dinheiro de verdade dos clientes. Ligar agora?
          </p>
          <div className="hr-actions">
            <button
              type="button"
              className="hr-button"
              onClick={() => void change(true, true)}
            >
              Ligar cobranças reais
            </button>
            <button
              type="button"
              className="hr-link"
              onClick={() => setAskLive(false)}
            >
              Voltar
            </button>
          </div>
        </div>
      ) : (
        <div className="hr-actions">
          <button
            type="button"
            className="hr-button"
            disabled={busy}
            onClick={() => void change(true)}
          >
            {busy
              ? "Conferindo…"
              : data.mode === "off"
                ? "Ligar"
                : "Conferir a conta de novo"}
          </button>
          {data.mode !== "off" && (
            <button
              type="button"
              className="hr-link"
              disabled={busy}
              onClick={() => void change(false)}
            >
              Desligar
            </button>
          )}
        </div>
      )}
      {data.payments.length > 0 && (
        <ul className="ad-online">
          {data.payments.map((payment) => (
            <li key={payment.id} data-status={payment.status}>
              <Link
                className="hr-link"
                to={homeRankAdminOrderPath(payment.quoteId)}
              >
                {payment.title}
              </Link>
              <span>
                {payment.test && "Teste. "}
                {TYPE[payment.type]} no{" "}
                {payment.method === "pix" ? "Pix" : "cartão"},{" "}
                {formatDate(payment.createdAt)}
                {payment.refunded ? (
                  <b>
                    {payment.refunded >= payment.charged
                      ? "Devolvido"
                      : `${formatMoney(payment.refunded)} devolvidos`}
                  </b>
                ) : null}
                {payment.problem && <b>{payment.problem}</b>}
              </span>
              <strong>{formatMoney(payment.charged)}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Aviso no pedido que recebeu um pagamento que não bateu. */
export function OnlineProblem({ orderId }: { orderId: string }) {
  const { data } = useOnlineSettings();
  const found = data?.payments.find(
    (payment) =>
      payment.quoteId === orderId &&
      payment.status === "attention" &&
      (payment.refunded ?? 0) < payment.charged,
  );
  if (!found) return null;
  return (
    <p className="ac-return" data-status="attention" role="alert">
      Entrou {formatMoney(found.charged)} pelo site, mas não foi somado aqui.{" "}
      {found.problem} Fale com o cliente e, se for o caso, devolva pela Stripe.
    </p>
  );
}
