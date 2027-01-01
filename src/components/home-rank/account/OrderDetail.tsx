import { DEPOSIT_POLICY } from "@/config/deposit-policy";
import { PUBLIC_ROUTES } from "@/config/routes";
import { sizeText } from "@/components/home-rank/piece-size";
import { useRef, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  Check,
  Copy,
  FileUp,
  Hourglass,
  PackageCheck,
  SearchCheck,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { homeRankModelPath } from "@/config/routes";
import type { AccountData } from "@/hooks/useAccountData";
import { commercialQuoteErrorText } from "@/pages/commercial/commercial-quote-error-text";
import { customerQuoteEventLabel } from "@/pages/commercial/customer-quote-event-label";
import {
  toRealOrder,
  type RealTonecosAccountOrder,
} from "@/services/account/tonart-real-account";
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
import { finishText } from "@/services/quotes/order-pieces";
import { CardPrice } from "../CardPrice";
import { formatMoney } from "../ranks";
import { orderView, type OrderView } from "./order-status";
import { formatDate, LoadError, Picture, Tracker } from "./parts";
import { Refunds } from "./Refunds";
import { paymentStep } from "./payment-step";
import { accountPath } from "./sections";
import { UseCoins } from "./UseCoins";
import { OnlinePay, PaymentReturn, useOnlineOptions } from "./OnlinePay";

const PAY_TITLE = {
  deposit: "Pague a entrada para reservar",
  final: "Pague o restante",
  full: "Pague seu pedido",
} as const;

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
        {state === "done" ? (
          <Check size={20} aria-hidden="true" />
        ) : (
          <Copy size={20} aria-hidden="true" />
        )}
        <span aria-live="polite">
          {state === "done"
            ? "Copiada"
            : state === "failed"
              ? "Selecione e copie"
              : "Copiar chave"}
        </span>
      </button>
    </div>
  );
}

function Proof({
  quote,
  example,
  onSent,
}: {
  quote: CustomerCatalogQuote;
  example: boolean;
  onSent: () => void;
}) {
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
      setError(
        reason instanceof Error
          ? reason.message
          : "Esse arquivo não serve. Use JPG, PNG ou PDF.",
      );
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
      if (
        reason instanceof Error &&
        reason.message === "catalog_preorder_voucher_response_invalid"
      )
        onSent();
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
          <b>
            {file
              ? file.name
              : quote.paymentVoucherRejectionReason
                ? "Enviar comprovante corrigido"
                : "Já pagou? Envie o comprovante"}
          </b>
          {file
            ? "Toque para trocar"
            : `JPG, PNG ou PDF de até ${Math.round(MAX_PAYMENT_VOUCHER_SIZE / 1048576)} MB`}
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
      {error && (
        <p className="hr-error" role="alert">
          {error}
        </p>
      )}
      {file && (
        <button
          type="button"
          className="hr-button"
          disabled={busy}
          onClick={() => void send()}
        >
          {busy ? "Enviando…" : "Enviar comprovante"}
        </button>
      )}
    </div>
  );
}

function Payment({
  quote,
  view,
  example,
  onChange,
}: {
  quote: CustomerCatalogQuote;
  view: OrderView;
  example: boolean;
  onChange: () => void;
}) {
  const step = paymentStep(quote);
  const status = quote.paymentStatus ?? "pending";
  const online = useOnlineOptions(quote, example);
  if (status === "refunded") {
    return (
      <div className="hr-panel ac-pay ac-state" data-tone="ok" role="status">
        <Undo2 size={40} strokeWidth={2.25} aria-hidden="true" />
        <div>
          <h2>Pagamento devolvido</h2>
          <p>
            O dinheiro volta por onde você pagou. Se usou Coins, eles voltam
            quando o pedido é encerrado.
          </p>
        </div>
      </div>
    );
  }
  if (quote.status === "archived") {
    return (
      <div className="hr-panel ac-pay">
        <h2>Pedido encerrado</h2>
        <p>
          {quote.commercialOfferSnapshot
            ? "Se havia Coins reservados, eles voltaram para o seu saldo."
            : "Não há nada a pagar."}
        </p>
      </div>
    );
  }
  if (step.ready || online) {
    const type = online?.type ?? step.type;
    const amount = online?.amount ?? step.amount;
    // Pelo site confirma sozinho; o Pix com comprovante fica como segunda opção.
    const manual = (
      <>
        {step.ready && step.pixKey && <CopyKey value={step.pixKey} />}
        {step.ready && step.link && (
          <a
            className="hr-button"
            href={step.link}
            target="_blank"
            rel="noreferrer"
          >
            Abrir link de pagamento
          </a>
        )}
        {step.ready && quote.paymentInstructions && (
          <p className="ac-instructions">{quote.paymentInstructions}</p>
        )}
        {step.canSendProof && (
          <Proof quote={quote} example={example} onSent={onChange} />
        )}
      </>
    );
    return (
      <div className="hr-panel ac-pay" data-due="true">
        <h2>{PAY_TITLE[type]}</h2>
        {amount !== null && <strong>{formatMoney(amount)}</strong>}
        {type === "deposit" && (
          <p>
            {DEPOSIT_POLICY.short}{" "}
            <Link className="hr-link" to={PUBLIC_ROUTES.homeRankTerms}>
              Ler a regra completa
            </Link>
          </p>
        )}
        {quote.paymentVoucherRejectionReason && (
          <p className="hr-error" role="alert">
            Não conseguimos aceitar o último comprovante:{" "}
            {quote.paymentVoucherRejectionReason}
          </p>
        )}
        {online && (
          <OnlinePay
            quoteId={quote.id}
            options={online}
            example={example}
            onChange={onChange}
          />
        )}
        {!online &&
          step.type !== "deposit" &&
          step.amount !== null &&
          !quote.commercialOfferSnapshot && <CardPrice price={step.amount} />}
        {online && step.ready ? (
          <details
            className="ac-direct"
            open={Boolean(quote.paymentVoucherRejectionReason)}
          >
            <summary>Prefiro pagar direto, com comprovante</summary>
            <div>{manual}</div>
          </details>
        ) : (
          manual
        )}
      </div>
    );
  }
  const [tone, Icon, title, text] = payNotice(quote, status, view.done);
  return (
    <div className="hr-panel ac-pay ac-state" data-tone={tone} role="status">
      <Icon size={40} strokeWidth={2.25} aria-hidden="true" />
      <div>
        <h2>{title}</h2>
        {status === "under_review" && step.amount !== null && (
          <strong>{formatMoney(step.amount)}</strong>
        )}
        <p>{text}</p>
      </div>
    </div>
  );
}

/** Cor e ícone dizem de quem é a vez antes de ler: azul com a equipe, verde resolvido, claro esperando. */
function payNotice(
  quote: CustomerCatalogQuote,
  status: string,
  done: boolean,
): [
  tone: "team" | "ok" | "wait",
  icon: LucideIcon,
  title: string,
  text: string,
] {
  if (status === "under_review")
    return [
      "team",
      SearchCheck,
      "Comprovante recebido",
      "Agora é com a gente. Conferimos na conta e avisamos por e-mail e no sininho. Você não precisa fazer mais nada.",
    ];
  if (status === "fully_paid")
    return [
      "ok",
      BadgeCheck,
      "Tudo pago",
      done
        ? "Obrigado por mais uma peça na estante."
        : "Agora é com a gente. Acompanhe cada etapa por aqui.",
    ];
  if (status === "deposit_paid" && quote.readyForFinalPayment)
    return [
      "ok",
      PackageCheck,
      "Sua peça ficou pronta",
      `${quote.remainingAmount === null ? "O restante" : `Faltam ${formatMoney(quote.remainingAmount)}`}. Os dados para pagar aparecem aqui em breve.`,
    ];
  if (status === "deposit_paid")
    return [
      "ok",
      BadgeCheck,
      "Entrada confirmada",
      "Sua vaga está garantida. O restante só é cobrado quando a peça estiver pronta.",
    ];
  if (quote.quotedAmount === null)
    return [
      "wait",
      Hourglass,
      "Calculando seu orçamento",
      "A equipe está definindo valor e prazo. Nada foi cobrado.",
    ];
  return [
    "wait",
    Hourglass,
    "Pagamento chegando",
    "O valor está definido. Os dados para pagar aparecem aqui em breve.",
  ];
}

function Values({ quote }: { quote: CustomerCatalogQuote }) {
  const offer = quote.commercialOfferSnapshot;
  const rows: Array<[string, string]> = [];
  if (offer) {
    rows.push(["Preço da peça", formatMoney(offer.itemListPriceBrl)]);
    if (offer.itemDiscountBrl > 0)
      rows.push([
        `Desconto de assinante (${offer.subscriberDiscountBasisPoints / 100}%)`,
        `−${formatMoney(offer.itemDiscountBrl)}`,
      ]);
    rows.push([
      "Frete",
      quote.commercialShippingAmountBrl === null
        ? "A confirmar"
        : formatMoney(quote.commercialShippingAmountBrl),
    ]);
    if (offer.coinsApplied > 0)
      rows.push(["Coins usados", `−${formatMoney(offer.coinsApplied)}`]);
  } else {
    if (quote.discountAmount > 0 && quote.listAmount !== null) {
      rows.push(["Valor antes do desconto", formatMoney(quote.listAmount)]);
      rows.push([
        `Desconto (${quote.discountPercent}%)`,
        `−${formatMoney(quote.discountAmount)}`,
      ]);
    }
    if (quote.coinAmountApplied > 0)
      rows.push(["Coins usados", `−${formatMoney(quote.coinAmountApplied)}`]);
    if (quote.isPreorder && quote.depositAmount !== null)
      rows.push(["Entrada", formatMoney(quote.depositAmount)]);
  }
  if (quote.remainingAmount !== null)
    rows.push([
      quote.isPreorder ? "Restante, com a peça pronta" : "Falta pagar",
      formatMoney(quote.remainingAmount),
    ]);
  rows.push([
    "Total",
    quote.quotedAmount === null
      ? "Em análise"
      : formatMoney(quote.quotedAmount),
  ]);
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

function CancelOrder({
  id,
  example,
  onDone,
}: {
  id: string;
  example: boolean;
  onDone: () => void;
}) {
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
      <p>
        Os Coins reservados voltam para o seu saldo. Se você já pagou a entrada,
        fale com a equipe antes: ela só é devolvida em até 7 dias do pagamento.
      </p>
      {error && (
        <p className="hr-error" role="alert">
          {error}
        </p>
      )}
      <div className="hr-actions">
        <button
          type="button"
          className="hr-button"
          disabled={busy}
          onClick={() => void cancel()}
        >
          {busy ? "Cancelando…" : "Cancelar mesmo assim"}
        </button>
        <button
          type="button"
          className="hr-link"
          disabled={busy}
          onClick={() => setAsking(false)}
        >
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
      const page = await loadMyCatalogQuotePage(session.id, {
        limit: 1,
        offset: 0,
        quoteId: id,
      });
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
  if (detail.isError)
    return <LoadError what="O pedido" retry={() => void detail.refetch()} />;
  if (detail.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando pedido"
      />
    );
  if (detail.data === null) {
    return (
      <div className="hr-empty">
        <h1>Esse pedido não está na sua conta.</h1>
        {back}
      </div>
    );
  }
  const { quote, events } = detail.data;
  // Pedidos antigos podem não estar na página carregada da conta.
  const order: RealTonecosAccountOrder = known ?? toRealOrder(quote);
  const view = orderView(order);
  const offer = quote.commercialOfferSnapshot;
  const scale = offer?.scale ?? quote.scale;
  const finish = offer?.finishing ?? quote.finishing;
  const message = quote.responseMessage;

  return (
    <article className="ac-detail">
      {back}
      <PaymentReturn
        onChange={refresh}
        paid={
          quote.paymentStatus === "fully_paid" ||
          (quote.paymentStatus === "deposit_paid" &&
            !quote.readyForFinalPayment)
        }
      />
      <header className="ac-detail-top">
        <Picture src={data.orderCover(quote.id)} name={order.modelSummary} />
        <div>
          <b className="ac-tag">{view.label}</b>
          <h1>{order.modelSummary}</h1>
          <p>{view.text}</p>
          {view.step !== null && <Tracker step={view.step} />}
          {order.trackingCode && (
            <p className="ac-tracking">
              Rastreio{order.trackingCarrier ? ` ${order.trackingCarrier}` : ""}
              : <b>{order.trackingCode}</b>
            </p>
          )}
        </div>
      </header>
      <div className="ac-detail-grid">
        <div>
          {message && (
            <blockquote className="ac-reply">
              <p>{message}</p>
              <cite>Equipe TONART Studio</cite>
            </blockquote>
          )}
          <section>
            <h2>Seu pedido</h2>
            {order.items.length > 0 && (
              <ul className="ac-items">
                {order.items.map((item) => (
                  <li key={item.slug}>
                    <Link className="hr-link" to={homeRankModelPath(item.slug)}>
                      {item.name}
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
                <dd>{finishText(finish)}</dd>
              </div>
              <div>
                <dt>Número do pedido</dt>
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
          {paymentStep(quote).canCancel && (
            <CancelOrder id={quote.id} example={example} onDone={refresh} />
          )}
        </div>
        <aside>
          <Payment
            quote={quote}
            view={view}
            example={example}
            onChange={refresh}
          />
          <UseCoins quote={quote} data={data} onChange={refresh} />
          <section className="ac-values">
            <h2>Valores</h2>
            <Values quote={quote} />
          </section>
          {!example && <Refunds orderId={quote.id} />}
          {quote.isPreorder &&
            quote.paymentStatus === "deposit_paid" &&
            !paymentStep(quote).ready &&
            quote.remainingAmount !== null && (
              <CardPrice price={quote.remainingAmount} />
            )}
          <p className="hr-note">
            Dúvida sobre este pedido?{" "}
            <a
              className="hr-link"
              href="https://ig.me/m/tonecosstudios"
              target="_blank"
              rel="noreferrer"
            >
              Fale com a equipe
            </a>
          </p>
        </aside>
      </div>
    </article>
  );
}
