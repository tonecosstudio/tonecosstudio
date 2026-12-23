import { sizeText } from "@/components/home-rank/piece-size";
import { useRef, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FileUp } from "lucide-react";
import { homeRankModelPath } from "@/config/routes";
import type { AccountData } from "@/hooks/useAccountData";
import { commercialQuoteErrorText } from "@/pages/commercial/commercial-quote-error-text";
import { customerQuoteEventLabel } from "@/pages/commercial/customer-quote-event-label";
import type { RealTonecosAccountOrder } from "@/services/account/tonart-real-account";
import { exampleAccount } from "@/services/collector/account-example";
import { exampleOrderDetail } from "@/services/collector/order-example";
import { cancelTonartExtraOrder } from "@/services/commercial/tonart-extra-order-service";
import {
  loadMyCatalogQuotePage,
  submitCatalogPreorderVoucher,
  type CustomerCatalogQuote,
} from "@/services/customer/catalog-quote-service";
import {
  ALLOWED_PAYMENT_VOUCHER_TYPES,
  MAX_PAYMENT_VOUCHER_SIZE,
  validatePaymentVoucher,
} from "@/services/payments/payment-voucher-storage-service";
import { loadCatalogQuoteHistory } from "@/services/quotes/catalog-quote-history-service";
import { CardPrice } from "../CardPrice";
import { formatMoney } from "../ranks";
import { orderView, type OrderView } from "./order-status";
import { formatDate, LoadError, Picture, Tracker } from "./parts";
import { paymentStep } from "./payment-step";
import { accountPath } from "./sections";
import { UseCoins } from "./UseCoins";

const FINISH: Record<string, string> = { pintado: "Pintada à mão", painted: "Pintada à mão", "sem pintura": "Sem pintura", unpainted: "Sem pintura" };
const PAY_TITLE = { deposit: "Pague a entrada para reservar", final: "Pague o restante", full: "Pague seu pedido" } as const;

function CopyKey({ value }: { value: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState("done");
      window.setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("failed");
    }
  };
  return (
    <div className="ac-pix">
      <span>Chave Pix</span>
      <b>{value}</b>
      <button type="button" className="hr-button" onClick={() => void copy()}>
        {state === "done" ? <Check size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
        <span aria-live="polite">{state === "done" ? "Copiada" : state === "failed" ? "Selecione e copie" : "Copiar chave"}</span>
      </button>
    </div>
  );
}

function Proof({ quote, example, onSent }: { quote: CustomerCatalogQuote; example: boolean; onSent: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const choose = (next: File | undefined) => {
    setError("");
    setFile(null);
    if (!next) return;
    try {
      validatePaymentVoucher(next);
      setFile(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Esse arquivo não serve. Use JPG, PNG ou PDF.");
    }
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    choose(event.dataTransfer.files[0]);
  };
  const send = async () => {
    if (!file || busy) return;
    if (example) {
      setError("Na prévia local o comprovante não é enviado.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await submitCatalogPreorderVoucher({
        quoteId: quote.id,
        paymentType: paymentStep(quote).type,
        file,
        previousVoucherPath: quote.paymentVoucherPath,
      });
      setFile(null);
      onSent();
    } catch (reason) {
      setError(commercialQuoteErrorText(reason));
      // O envio pode ter valido mesmo com resposta inesperada: confere no servidor.
      if (reason instanceof Error && reason.message === "catalog_preorder_voucher_response_invalid") onSent();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ac-proof">
      <button
        type="button"
        className="ac-drop"
        data-over={over}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <FileUp size={28} aria-hidden="true" />
        <span>
          <b>{file ? file.name : quote.paymentVoucherRejectionReason ? "Enviar comprovante corrigido" : "Já pagou? Envie o comprovante"}</b>
          {file ? "Toque para trocar" : `JPG, PNG ou PDF de até ${Math.round(MAX_PAYMENT_VOUCHER_SIZE / 1048576)} MB`}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="Comprovante de pagamento"
        accept={ALLOWED_PAYMENT_VOUCHER_TYPES.join(",")}
        onChange={(event) => {
          choose(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {error && <p className="hr-error" role="alert">{error}</p>}
      {file && (
        <button type="button" className="hr-button" disabled={busy} onClick={() => void send()}>
          {busy ? "Enviando…" : "Enviar comprovante"}
        </button>
      )}
    </div>
  );
}

function Payment({ quote, view, example, onChange }: { quote: CustomerCatalogQuote; view: OrderView; example: boolean; onChange: () => void }) {
  const step = paymentStep(quote);
  const status = quote.paymentStatus ?? "pending";
  if (quote.status === "archived") {
    return (
      <div className="hr-panel ac-pay">
        <h2>Pedido encerrado</h2>
        <p>{quote.commercialOfferSnapshot ? "Se havia Coins reservados, eles voltaram para o seu saldo." : "Não há nada a pagar."}</p>
      </div>
    );
  }
  if (step.ready) {
    return (
      <div className="hr-panel ac-pay" data-due="true">
        <h2>{PAY_TITLE[step.type]}</h2>
        {step.amount !== null && <strong>{formatMoney(step.amount)}</strong>}
        {quote.paymentVoucherRejectionReason && (
          <p className="hr-error" role="alert">
            Não conseguimos aceitar o último comprovante: {quote.paymentVoucherRejectionReason}
          </p>
        )}
        {step.type !== "deposit" && step.amount !== null && !quote.commercialOfferSnapshot && <CardPrice price={step.amount} />}
        {step.pixKey && <CopyKey value={step.pixKey} />}
        {step.link && (
          <a className="hr-button" href={step.link} target="_blank" rel="noreferrer">
            Abrir link de pagamento
          </a>
        )}
        {quote.paymentInstructions && <p className="ac-instructions">{quote.paymentInstructions}</p>}
        {step.canSendProof && <Proof quote={quote} example={example} onSent={onChange} />}
      </div>
    );
  }
  const [title, text] =
    status === "under_review"
      ? ["Conferindo seu pagamento", "Recebemos o comprovante. Avisamos aqui assim que a equipe confirmar."]
      : status === "fully_paid"
        ? ["Tudo pago", view.done ? "Obrigado por mais uma peça na estante." : "Agora é com a gente. Acompanhe cada etapa por aqui."]
        : status === "deposit_paid" && quote.readyForFinalPayment
          ? ["Sua peça ficou pronta", `${quote.remainingAmount === null ? "O restante" : `Faltam ${formatMoney(quote.remainingAmount)}`}. Os dados para pagar aparecem aqui em breve.`]
        : status === "deposit_paid"
          ? ["Entrada confirmada", "O restante só é cobrado quando a peça estiver pronta."]
          : quote.quotedAmount === null
            ? ["Calculando seu orçamento", "A equipe está definindo valor e prazo. Nada foi cobrado."]
            : ["Pagamento chegando", "O valor está definido. Os dados para pagar aparecem aqui em breve."];
  return (
    <div className="hr-panel ac-pay">
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

function Values({ quote }: { quote: CustomerCatalogQuote }) {
  const offer = quote.commercialOfferSnapshot;
  const rows: Array<[string, string]> = [];
  if (offer) {
    rows.push(["Preço da peça", formatMoney(offer.itemListPriceBrl)]);
    if (offer.itemDiscountBrl > 0) rows.push([`Desconto de assinante (${offer.subscriberDiscountBasisPoints / 100}%)`, `−${formatMoney(offer.itemDiscountBrl)}`]);
    rows.push(["Frete", quote.commercialShippingAmountBrl === null ? "A confirmar" : formatMoney(quote.commercialShippingAmountBrl)]);
    if (offer.coinsApplied > 0) rows.push(["Coins usados", `−${formatMoney(offer.coinsApplied)}`]);
  } else {
    if (quote.discountAmount > 0 && quote.listAmount !== null) {
      rows.push(["Valor antes do desconto", formatMoney(quote.listAmount)]);
      rows.push([`Desconto (${quote.discountPercent}%)`, `−${formatMoney(quote.discountAmount)}`]);
    }
    if (quote.coinAmountApplied > 0) rows.push(["Coins usados", `−${formatMoney(quote.coinAmountApplied)}`]);
    if (quote.isPreorder && quote.depositAmount !== null) rows.push(["Entrada", formatMoney(quote.depositAmount)]);
  }
  if (quote.remainingAmount !== null) rows.push([quote.isPreorder ? "Com a peça pronta" : "Falta pagar", formatMoney(quote.remainingAmount)]);
  rows.push(["Total", quote.quotedAmount === null ? "Em análise" : formatMoney(quote.quotedAmount)]);
  return (
    <dl className="hr-summary">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function CancelOrder({ id, example, onDone }: { id: string; example: boolean; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cancel = async () => {
    if (example) return;
    setBusy(true);
    setError("");
    try {
      await cancelTonartExtraOrder(id);
      onDone();
    } catch (reason) {
      setError(commercialQuoteErrorText(reason));
    } finally {
      setBusy(false);
    }
  };
  if (!asking) {
    return (
      <button type="button" className="hr-link" onClick={() => setAsking(true)}>
        Cancelar pedido
      </button>
    );
  }
  return (
    <div className="hr-panel" role="group" aria-label="Confirmar cancelamento">
      <p>Os Coins reservados voltam para o seu saldo. Se você já pagou algum valor, fale com a equipe antes.</p>
      {error && <p className="hr-error" role="alert">{error}</p>}
      <div className="hr-actions">
        <button type="button" className="hr-button" disabled={busy} onClick={() => void cancel()}>
          {busy ? "Cancelando…" : "Cancelar mesmo assim"}
        </button>
        <button type="button" className="hr-link" disabled={busy} onClick={() => setAsking(false)}>
          Manter pedido
        </button>
      </div>
    </div>
  );
}

/** Tudo de um pedido em uma tela: etapa, pagamento, valores e histórico. */
export function OrderDetail({ id, data }: { id: string; data: AccountData }) {
  const queryClient = useQueryClient();
  const { example, session, account } = data;
  const known = account.data?.orders.find((order) => order.id === id);
  const detail = useQuery({
    queryKey: ["rank-order", session.id, id],
    queryFn: async () => {
      if (import.meta.env.DEV && example) {
        const fresh = exampleAccount().orders.find((order) => order.id === id);
        return fresh ? exampleOrderDetail(fresh) : null;
      }
      const page = await loadMyCatalogQuotePage(session.id, { limit: 1, offset: 0, quoteId: id });
      const quote = page.rows[0];
      if (!quote) return null;
      const history = await loadCatalogQuoteHistory([quote.id]);
      return { quote, events: history[quote.id] ?? [] };
    },
    enabled: !example || account.isSuccess,
    retry: false,
  });
  const refresh = () =>
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ["rank-order"] }),
      queryClient.invalidateQueries({ queryKey: ["rank-account"] }),
    ]);

  const back = (
    <Link className="hr-link" to={accountPath("pedidos")}>
      Voltar aos pedidos
    </Link>
  );
  if (detail.isError) return <LoadError what="O pedido" retry={() => void detail.refetch()} />;
  if (detail.isPending) return <div className="ac-skeleton" role="status" aria-label="Carregando pedido" />;
  if (detail.data === null) {
    return (
      <div className="hr-empty">
        <p>Esse pedido não está na sua conta.</p>
        {back}
      </div>
    );
  }
  const { quote, events } = detail.data;
  // Pedidos antigos podem não estar na página carregada da conta.
  const order: RealTonecosAccountOrder = known ?? {
    id: quote.id,
    kind: "quote",
    createdAt: quote.createdAt,
    status: quote.status as RealTonecosAccountOrder["status"],
    modelSummary: quote.items.map((item) => item.slug.replace(/-/g, " ")).join(", ") || "Pedido",
    itemsCount: quote.items.length,
    quotedAmount: quote.quotedAmount,
    depositAmount: quote.depositAmount,
    remainingAmount: quote.remainingAmount,
    paymentStatus: quote.paymentStatus as RealTonecosAccountOrder["paymentStatus"],
    currentStage: null,
    trackingCode: null,
    trackingCarrier: null,
  };
  const view = orderView(order);
  const offer = quote.commercialOfferSnapshot;
  const scale = offer?.scale ?? quote.scale;
  const finish = offer?.finishing ?? quote.finishing;
  const message = quote.responseMessage;

  return (
    <article className="ac-detail">
      {back}
      <header className="ac-detail-top">
        <Picture src={data.orderCover(quote.id)} name={order.modelSummary} />
        <div>
          <b className="ac-tag">{view.label}</b>
          <h1>{order.modelSummary}</h1>
          <p>{view.text}</p>
          {view.step !== null && <Tracker step={view.step} />}
          {order.trackingCode && (
            <p className="ac-tracking">
              Rastreio{order.trackingCarrier ? ` ${order.trackingCarrier}` : ""}: <b>{order.trackingCode}</b>
            </p>
          )}
        </div>
      </header>
      <div className="ac-detail-grid">
        <div>
          {message && (
            <blockquote className="ac-reply">
              <p>{message}</p>
              <cite>Equipe Tonart</cite>
            </blockquote>
          )}
          <section>
            <h2>Seu pedido</h2>
            {quote.items.length > 0 && (
              <ul className="ac-items">
                {quote.items.map((item) => (
                  <li key={item.slug}>
                    <Link className="hr-link" to={homeRankModelPath(item.slug)}>
                      {item.slug.replace(/-/g, " ")}
                    </Link>
                    {item.quantity > 1 && <b>{item.quantity} unidades</b>}
                  </li>
                ))}
              </ul>
            )}
            <dl className="hr-summary">
              <div>
                <dt>Tamanho</dt>
                <dd>{sizeText(scale, quote.notes)}</dd>
              </div>
              <div>
                <dt>Acabamento</dt>
                <dd>{FINISH[finish] ?? "A combinar"}</dd>
              </div>
              <div>
                <dt>Número</dt>
                <dd>{quote.id.slice(0, 8)}</dd>
              </div>
            </dl>
            {offer && <p className="hr-note">{offer.contentsDescription}</p>}
            {quote.notes && (
              <p className="hr-note">Você escreveu: {quote.notes}</p>
            )}
          </section>
          {events.length > 0 && (
            <section>
              <h2>Histórico</h2>
              <ol className="ac-history">
                {[...events].reverse().map((event) => (
                  <li key={event.id}>
                    <b>{customerQuoteEventLabel(event)}</b>
                    <span>{formatDate(event.createdAt)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {paymentStep(quote).canCancel && <CancelOrder id={quote.id} example={example} onDone={refresh} />}
        </div>
        <aside>
          <Payment quote={quote} view={view} example={example} onChange={refresh} />
          <UseCoins quote={quote} data={data} onChange={refresh} />
          <Values quote={quote} />
          {quote.isPreorder && quote.paymentStatus === "deposit_paid" && !paymentStep(quote).ready && quote.remainingAmount !== null && <CardPrice price={quote.remainingAmount} />}
          <p className="hr-note">
            Dúvida sobre este pedido?{" "}
            <a className="hr-link" href="https://ig.me/m/tonecosstudios" target="_blank" rel="noreferrer">
              Fale com a equipe
            </a>
          </p>
        </aside>
      </div>
    </article>
  );
}
