import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { CreditCard, QrCode } from "lucide-react";
import type { CustomerCatalogQuote } from "@/services/customer/catalog-quote-service";
import {
  confirmOnlinePayment,
  exampleOnlineOptions,
  loadOnlineOptions,
  onlinePaymentErrorText,
  startOnlinePayment,
  type OnlineMethod,
  type OnlineOptions,
  type OnlineStatus,
} from "@/services/payments/online-payment-service";
import { formatMoney } from "../ranks";
import { paymentStep } from "./payment-step";

/** O que dá para pagar pelo site agora. O banco decide; aqui só se evita perguntar à toa. */
export function useOnlineOptions(
  quote: CustomerCatalogQuote,
  example: boolean,
): OnlineOptions | null {
  const status = quote.paymentStatus ?? "pending";
  const step = paymentStep(quote);
  const payable =
    quote.status === "answered" &&
    (status === "pending" ||
      (status === "deposit_paid" && quote.readyForFinalPayment));
  const { data } = useQuery({
    queryKey: ["rank-order", "online", quote.id, status, step.type],
    queryFn: () =>
      example
        ? step.amount === null
          ? null
          : exampleOnlineOptions(step.type, step.amount)
        : loadOnlineOptions(quote.id),
    enabled: payable,
    retry: 1,
  });
  return payable ? (data ?? null) : null;
}

export function OnlinePay({
  quoteId,
  options,
  example,
  onChange,
}: {
  quoteId: string;
  options: OnlineOptions;
  example: boolean;
  onChange: () => void;
}) {
  const [busy, setBusy] = useState<OnlineMethod | null>(null);
  const [error, setError] = useState("");
  const pay = async (method: OnlineMethod) => {
    if (example) return setError("Na prévia local nada é cobrado.");
    setBusy(method);
    setError("");
    try {
      const { url } = await startOnlinePayment(quoteId, method);
      if (url) return window.location.assign(url);
      // A cobrança anterior foi paga enquanto isso.
      onChange();
    } catch (reason) {
      setError(onlinePaymentErrorText(reason));
    }
    setBusy(null);
  };
  const button = (method: OnlineMethod, total: number | null) =>
    total !== null && (
      <button
        type="button"
        className="ac-method"
        disabled={busy !== null}
        aria-label={`Pagar ${formatMoney(total)} com ${method === "pix" ? "Pix" : "cartão à vista"}`}
        onClick={() => void pay(method)}
      >
        {method === "pix" ? (
          <QrCode size={28} aria-hidden="true" />
        ) : (
          <CreditCard size={28} aria-hidden="true" />
        )}
        <span>
          <b>{method === "pix" ? "Pix" : "Cartão à vista"}</b>
          {busy === method
            ? "Abrindo a página segura…"
            : method === "pix"
              ? "Confirma na hora"
              : "Taxa já incluída"}
        </span>
        <strong>{formatMoney(total)}</strong>
      </button>
    );
  return (
    <div className="ac-online">
      {options.test && (
        <p className="ac-test">Modo de teste: nenhum valor é cobrado.</p>
      )}
      {button("pix", options.pix)}
      {button("card", options.card)}
      {error && (
        <p className="hr-error" role="alert">
          {error}
        </p>
      )}
      <p>
        O pagamento abre na página da Stripe e o pedido avança sozinho. Não
        precisa de comprovante.
      </p>
    </div>
  );
}

const RETURN_TEXT: Record<OnlineStatus | "checking" | "failed", string> = {
  checking: "Confirmando seu pagamento…",
  paid: "Pagamento confirmado. Obrigado!",
  attention:
    "Recebemos seu pagamento, mas o pedido tinha mudado. A equipe já foi avisada e vai falar com você.",
  processing:
    "Seu pagamento está sendo processado. Avisamos por e-mail assim que cair.",
  open: "O pagamento não foi concluído. Você pode tentar de novo abaixo.",
  expired: "Essa cobrança venceu. Você pode pagar de novo abaixo.",
  unknown: "Não encontramos esse pagamento neste pedido.",
  failed:
    "Não deu para confirmar agora. Se você pagou, o pedido atualiza sozinho em alguns minutos.",
};

/** Aviso na volta da página de pagamento. */
export function PaymentReturn({
  onChange,
  paid,
}: {
  onChange: () => void;
  /** O pedido já consta pago: a Stripe pode avisar antes desta conferência. */
  paid: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const [session] = useState(() => params.get("pagamento"));
  const [checked, setStatus] = useState<keyof typeof RETURN_TEXT>("checking");
  const status =
    paid && (checked === "checking" || checked === "failed") ? "paid" : checked;
  const started = useRef(false);
  useEffect(() => {
    if (!session || started.current) return;
    started.current = true;
    // Sem o código no endereço, recarregar a página não repete o aviso.
    setParams(
      (current) => {
        current.delete("pagamento");
        return current;
      },
      { replace: true },
    );
    void (async () => {
      try {
        setStatus(await confirmOnlinePayment(session));
        onChange();
      } catch {
        setStatus("failed");
      }
    })();
  }, [session, setParams, onChange]);
  if (!session) return null;
  return (
    <p className="ac-return" data-status={status} role="status">
      {RETURN_TEXT[status]}
    </p>
  );
}
