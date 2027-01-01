import { useState } from "react";
import { CreditCard, QrCode } from "lucide-react";
import type { MyCollection } from "@/services/collections/collections-service";
import {
  cancelCollectionPlan,
  onlinePaymentErrorText,
  openCollectionPortal,
  startCollectionPayment,
  type OnlineMethod,
} from "@/services/payments/online-payment-service";
import { formatMoney } from "../ranks";

const METHOD = {
  pix: {
    icon: QrCode,
    once: ["Pix", "Confirma na hora"],
    monthly: ["Pix Automático", "Você autoriza uma vez no app do banco"],
  },
  card: {
    icon: CreditCard,
    once: ["Cartão à vista", "Taxa já incluída"],
    monthly: ["Cartão todo mês", "Taxa já incluída"],
  },
} as const;

/** Pagar, resolver uma parcela que falhou ou cancelar a assinatura. */
export function CollectionPay({
  subscription,
  onChange,
}: {
  subscription: MyCollection;
  onChange: () => void;
}) {
  const { plan, deliveries } = subscription;
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const open = deliveries.filter((item) => !item.paid).length;
  const paid = deliveries.filter(
    (item) => item.paid && item.status !== "delivered",
  ).length;
  const run = async (name: string, action: () => Promise<{ url?: string }>) => {
    setBusy(name);
    setError("");
    try {
      const { url } = await action();
      if (url) return window.location.assign(url);
      setAsking(false);
      onChange();
    } catch (reason) {
      setError(onlinePaymentErrorText(reason));
    }
    setBusy("");
  };
  if (!plan) return null;
  const pay = (method: OnlineMethod, value: number | null | undefined) => {
    if (value === null || value === undefined) return null;
    const { icon: Icon, once, monthly } = METHOD[method];
    const [title, hint] = plan.recurring ? monthly : once;
    return (
      <button
        type="button"
        className="ac-method"
        disabled={busy !== ""}
        onClick={() =>
          void run(method, () =>
            startCollectionPayment(subscription.id, method),
          )
        }
      >
        <Icon size={28} aria-hidden="true" />
        <span>
          <b>{title}</b>
          {busy === method ? "Abrindo a página segura…" : hint}
        </span>
        <strong>
          {plan.recurring && `${plan.installments}x `}
          {formatMoney(value)}
        </strong>
      </button>
    );
  };
  return (
    <div className="ac-online">
      {plan.state === "due" && (
        <>
          <p>
            {plan.recurring
              ? `Falta começar o pagamento. A primeira parcela é agora, as outras uma por mês, e a cobrança para sozinha na última.`
              : "Falta pagar para garantir suas peças."}
          </p>
          {plan.test && (
            <p className="ac-test">Modo de teste: nenhum valor é cobrado.</p>
          )}
          {pay("pix", plan.pix)}
          {pay("card", plan.card)}
        </>
      )}
      {plan.state === "active" && (
        <p>
          Cobrança automática ligada
          {plan.method === "pix" ? " no Pix" : " no cartão"}:{" "}
          {formatMoney(plan.charged ?? 0)} por mês.
        </p>
      )}
      {plan.state === "late" && (
        <p className="hr-error" role="alert">
          A última parcela não passou. Confira o cartão ou o saldo: a próxima
          peça espera por ela.
        </p>
      )}
      {plan.state !== "due" && (
        <button
          type="button"
          className={plan.state === "late" ? "hr-button" : "hr-link"}
          disabled={busy !== ""}
          onClick={() =>
            void run("portal", () => openCollectionPortal(subscription.id))
          }
        >
          {busy === "portal"
            ? "Abrindo…"
            : plan.state === "late"
              ? "Resolver o pagamento"
              : "Trocar a forma de pagamento"}
        </button>
      )}
      {error && (
        <p className="hr-error" role="alert">
          {error}
        </p>
      )}
      {open > 0 && !asking && (
        <button
          type="button"
          className="hr-link"
          disabled={busy !== ""}
          onClick={() => setAsking(true)}
        >
          Cancelar assinatura
        </button>
      )}
      {asking && (
        <div role="group" aria-label="Cancelar assinatura">
          <p>
            Nada mais será cobrado e{" "}
            {open === 1 ? "a peça" : `as ${open} peças`} sem pagamento{" "}
            {open === 1 ? "sai" : "saem"} da sua coleção.
            {paid > 0 &&
              ` Você ainda recebe ${paid === 1 ? "a que já pagou" : `as ${paid} que já pagou`}.`}
          </p>
          <div className="hr-actions">
            <button
              type="button"
              className="hr-button"
              disabled={busy !== ""}
              onClick={() =>
                void run("cancel", async () => {
                  await cancelCollectionPlan(subscription.id);
                  return {};
                })
              }
            >
              {busy === "cancel" ? "Cancelando…" : "Cancelar assinatura"}
            </button>
            <button
              type="button"
              className="hr-link"
              disabled={busy !== ""}
              onClick={() => setAsking(false)}
            >
              Manter
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
