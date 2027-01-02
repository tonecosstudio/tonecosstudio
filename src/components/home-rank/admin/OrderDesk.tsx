import { sizeText } from "@/components/home-rank/piece-size";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, MessageCircle } from "lucide-react";
import {
  homeRankAdminCustomerPath,
  homeRankModelPath,
  homeRankOrderPath,
} from "@/config/routes";
import {
  useCovers,
  useCustomerRank,
  useDeskAction,
  type Desk,
} from "@/hooks/useDesk";
import type { DeskCustomers } from "@/hooks/useDeskCustomers";
import {
  answerOrder,
  archiveOrder,
  confirmPayment,
  cashbackBase,
  grantCashback,
  depositFor,
  openVoucher,
  rejectVoucher,
  releaseBalance,
  sendCharge,
  setOrderStage,
} from "@/services/admin/desk/desk-service";
import {
  BOARD,
  chargeOf,
  discounted,
  LANES,
  laneOf,
  laneTag,
  noticeFor,
  paidOf,
  parseMoney,
  STAGES,
  whatsappLink,
  type DeskOrder,
} from "@/services/admin/desk/order-lanes";
import { finishText } from "@/services/quotes/order-pieces";
import type { ProductionStage } from "@/types/production";
import { useFixedTotal } from "../FixedPrice";
import { formatMoney, pieceLabel } from "../ranks";
import { formatDate, LoadError, Picture } from "../account/parts";
import { age, coinText, Fail, nameOf } from "./parts";
import { adminPath } from "./sections";
import { OnlineProblem, useOnlineSettings } from "./OnlinePayments";
import { Refunds } from "../account/Refunds";
import { registerRefund } from "@/services/payments/online-payment-service";

type Props = { order: DeskOrder; done: () => Promise<unknown> };
const CHARGE_NAME = {
  deposit: "entrada",
  final: "restante",
  full: "pagamento integral",
} as const;
const PIX_MEMORY = "tonart-admin-pix";
const savedPix = () => {
  try {
    return localStorage.getItem(PIX_MEMORY) ?? "";
  } catch {
    return "";
  }
};

function Answer({ order, done }: Props) {
  const freight = order.offer !== null;
  const fixed = useFixedTotal(order.items);
  const [value, setValue] = useState("");
  const [discount, setDiscount] = useState("0");
  const [message, setMessage] = useState("");
  const { busy, error, run } = useDeskAction();
  const list = parseMoney(value);
  const percent = Number(discount);
  const validPercent =
    Number.isInteger(percent) && percent >= 0 && percent <= 50;
  const total =
    list === null || !validPercent
      ? null
      : freight
        ? list
        : discounted(list, percent);
  const deposit = useQuery({
    queryKey: ["desk-deposit", total],
    queryFn: () => depositFor(total!),
    enabled: !freight && order.isPreorder && total !== null && total > 0,
  });
  const valid =
    total !== null &&
    (freight ? total >= 0 : total > 0) &&
    message.trim() !== "";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid)
      void run(async () => {
        await answerOrder(order, {
          list: list!,
          discount: percent,
          message: message.trim(),
        });
        await done();
      });
  };
  return (
    <form className="hr-panel ad-act" onSubmit={submit}>
      <h2>{freight ? "Confirme o frete" : "Responda com o valor"}</h2>
      <div className="ad-two">
        <label>
          {freight ? "Frete (R$)" : "Valor da peça (R$)"}
          <input
            required
            inputMode="decimal"
            placeholder="420,00"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-invalid={value !== "" && list === null}
          />
        </label>
        {!freight && (
          <label>
            Desconto (%)
            <input
              type="number"
              min="0"
              max="50"
              step="1"
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
          </label>
        )}
      </div>
      {!freight && fixed !== null && (
        <button
          type="button"
          className="hr-link ad-fixed"
          onClick={() => setValue(String(fixed.total).replace(".", ","))}
        >
          Usar {formatMoney(fixed.total)}, preço fixo de {fixed.names}
        </button>
      )}
      {value !== "" && list === null && (
        <p className="hr-error">Escreva o valor assim: 1.234,56</p>
      )}
      <label>
        Mensagem para o cliente
        <textarea
          required
          rows={4}
          maxLength={2000}
          placeholder="Prazo, tamanho e o que está incluso"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </label>
      {!freight && total !== null && total > 0 && (
        <dl className="hr-summary">
          <div>
            <dt>O cliente vê</dt>
            <dd>{formatMoney(total)}</dd>
          </div>
          {order.isPreorder && typeof deposit.data === "number" && (
            <>
              <div>
                <dt>Entrada para reservar</dt>
                <dd>{formatMoney(deposit.data)}</dd>
              </div>
              <div>
                <dt>Com a peça pronta</dt>
                <dd>{formatMoney(total - deposit.data)}</dd>
              </div>
            </>
          )}
        </dl>
      )}
      <Fail text={error} />
      <button type="submit" className="hr-button" disabled={busy || !valid}>
        {busy ? "Enviando…" : "Enviar orçamento"}
      </button>
    </form>
  );
}

function Charge({ order, done }: Props) {
  const charge = chargeOf(order);
  const [pixKey, setPixKey] = useState(savedPix);
  const [link, setLink] = useState("");
  const [instructions, setInstructions] = useState(
    "Confira o nome do recebedor antes de confirmar e envie o comprovante nesta página.",
  );
  const [confirming, setConfirming] = useState(false);
  const { busy, error, run } = useDeskAction();
  const [again, setAgain] = useState(!order.chargeSent);
  const validLink = link.trim() === "" || /^https:\/\/\S+$/.test(link.trim());
  const valid =
    charge.amount !== null &&
    charge.amount > 0 &&
    validLink &&
    (pixKey.trim() !== "" || link.trim() !== "");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    void run(async () => {
      await sendCharge(order, {
        pixKey: pixKey.trim(),
        link: link.trim(),
        instructions: instructions.trim(),
      });
      try {
        localStorage.setItem(PIX_MEMORY, pixKey.trim());
      } catch {
        // Sem armazenamento, só não lembra a chave da próxima vez.
      }
      setAgain(false);
      await done();
    });
  };
  return (
    <form className="hr-panel ad-act" onSubmit={submit}>
      <h2>
        {again
          ? `Cobre ${charge.type === "deposit" ? "a" : "o"} ${CHARGE_NAME[charge.type]}`
          : "Esperando o cliente pagar"}
      </h2>
      {charge.amount !== null && (
        <strong className="ad-value">{formatMoney(charge.amount)}</strong>
      )}
      {order.voucherRejection && (
        <p>Último comprovante recusado: {order.voucherRejection}</p>
      )}
      {again ? (
        <>
          <label>
            Chave Pix
            <input
              autoComplete="off"
              value={pixKey}
              onChange={(event) => setPixKey(event.target.value)}
            />
          </label>
          <label>
            Link de pagamento (opcional)
            <input
              type="url"
              placeholder="https://"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              aria-invalid={!validLink}
            />
          </label>
          <label>
            Instruções
            <textarea
              rows={2}
              maxLength={1000}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
            />
          </label>
          <button type="submit" className="hr-button" disabled={busy || !valid}>
            {busy ? "Enviando…" : "Mostrar na conta do cliente"}
          </button>
        </>
      ) : (
        <>
          <p>
            {order.payOnline
              ? "Ele já pode pagar pelo site. Quando o pagamento cair, o pedido avança sozinho e você recebe um e-mail."
              : "Os dados para pagar já estão na conta dele. O comprovante aparece aqui assim que for enviado."}
          </p>
          <button
            type="button"
            className="hr-link"
            onClick={() => setAgain(true)}
          >
            {order.payOnline
              ? "Mandar também a minha chave Pix"
              : "Trocar os dados de pagamento"}
          </button>
        </>
      )}
      <Fail text={error} />
      {confirming ? (
        <div
          className="ad-confirm"
          role="group"
          aria-label="Confirmar recebimento"
        >
          <p>
            Você conferiu{" "}
            {charge.amount === null ? "o valor" : formatMoney(charge.amount)} na
            conta da TONART Studio? Isso não pode ser desfeito por aqui.
          </p>
          <div className="hr-actions">
            <button
              type="button"
              className="hr-button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await confirmPayment(order);
                  await done();
                })
              }
            >
              Sim, já recebi
            </button>
            <button
              type="button"
              className="hr-link"
              onClick={() => setConfirming(false)}
            >
              Voltar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="hr-link"
          onClick={() => setConfirming(true)}
        >
          Recebi por fora, sem comprovante
        </button>
      )}
    </form>
  );
}

function Review({ order, done, example }: Props & { example: boolean }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const { busy, error, run } = useDeskAction();
  const type = order.voucher?.type ?? chargeOf(order).type;
  const amount =
    type === "deposit"
      ? order.deposit
      : type === "final"
        ? order.remaining
        : (order.remaining ?? order.total);
  const open = () => {
    if (example) {
      setNotice(
        "No exemplo não existe arquivo. No site, o comprovante abre em outra aba.",
      );
      return;
    }
    // A aba nasce no clique; depois da espera o navegador bloquearia.
    const tab = window.open("", "_blank");
    void run(async () => {
      try {
        const url = await openVoucher(order);
        if (tab) {
          tab.opener = null;
          tab.location.href = url;
        } else window.location.href = url;
      } catch (failure) {
        tab?.close();
        throw failure;
      }
    });
  };
  return (
    <div className="hr-panel ad-act" data-due="true">
      <h2>
        Confira {type === "deposit" ? "a" : "o"} {CHARGE_NAME[type]}
      </h2>
      {amount !== null && (
        <strong className="ad-value">{formatMoney(amount)}</strong>
      )}
      <p>Compare valor, data e nome com o extrato antes de aprovar.</p>
      <button
        type="button"
        className="hr-button ad-open"
        disabled={busy}
        onClick={open}
      >
        <ExternalLink size={20} aria-hidden="true" />
        Abrir comprovante
      </button>
      {notice && <p role="status">{notice}</p>}
      <Fail text={error} />
      {rejecting ? (
        <form
          className="ad-confirm"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim())
              void run(async () => {
                await rejectVoucher(order, reason.trim());
                await done();
              });
          }}
        >
          <label>
            O que está errado?
            <textarea
              required
              rows={2}
              maxLength={500}
              placeholder="O cliente lê esta mensagem"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="hr-actions">
            <button
              type="submit"
              className="hr-button"
              disabled={busy || !reason.trim()}
            >
              Recusar e avisar
            </button>
            <button
              type="button"
              className="hr-link"
              onClick={() => setRejecting(false)}
            >
              Voltar
            </button>
          </div>
        </form>
      ) : (
        <div className="hr-actions">
          <button
            type="button"
            className="hr-button ad-yes"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await confirmPayment(order);
                await done();
              })
            }
          >
            {busy ? "Salvando…" : "Aprovar pagamento"}
          </button>
          <button
            type="button"
            className="hr-link"
            disabled={busy}
            onClick={() => setRejecting(true)}
          >
            Recusar
          </button>
        </div>
      )}
    </div>
  );
}

function Production({ order, done }: Props) {
  const [stage, setStage] = useState<ProductionStage>(
    order.stage ?? "payment_confirmed",
  );
  const [code, setCode] = useState(order.trackingCode ?? "");
  const [carrier, setCarrier] = useState(order.trackingCarrier ?? "Correios");
  const { busy, error, run } = useDeskAction();
  const paid = order.paymentStatus === "fully_paid";
  const index = STAGES.findIndex((item) => item.id === order.stage);
  const next = STAGES[index + 1];
  const locked = (id: ProductionStage) =>
    !paid && (id === "shipped" || id === "delivered");
  const validCode =
    code.trim() === "" || /^[A-Za-z0-9][A-Za-z0-9 -]{5,31}$/.test(code.trim());
  const save = (target: ProductionStage) =>
    run(async () => {
      await setOrderStage(
        order,
        target,
        target === "shipped" || target === "delivered"
          ? { code: code.trim(), carrier: carrier.trim() }
          : undefined,
      );
      setStage(target);
      await done();
    });
  return (
    <section className="hr-panel ad-act">
      <h2>Etapa da peça</h2>
      <ol className="ad-stages">
        {STAGES.map((item, position) => (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={stage === item.id}
              data-done={position <= index}
              disabled={busy || locked(item.id)}
              onClick={() => setStage(item.id)}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ol>
      {(stage === "shipped" || stage === "delivered") && (
        <div className="ad-two">
          <label>
            Código de rastreio
            <input
              autoComplete="off"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              aria-invalid={!validCode}
            />
          </label>
          <label>
            Transportadora
            <input
              maxLength={60}
              value={carrier}
              onChange={(event) => setCarrier(event.target.value)}
            />
          </label>
        </div>
      )}
      {!paid && (
        <p className="hr-note">
          Enviar só libera depois do pagamento do restante.
        </p>
      )}
      <Fail text={error} />
      {stage !== order.stage || code.trim() !== (order.trackingCode ?? "") ? (
        <button
          type="button"
          className="hr-button"
          disabled={busy || !validCode}
          onClick={() => void save(stage)}
        >
          {busy
            ? "Salvando…"
            : `Salvar em ${STAGES.find((item) => item.id === stage)?.label.toLowerCase() ?? "etapa"}`}
        </button>
      ) : next && !locked(next.id) && next.id !== "shipped" ? (
        <button
          type="button"
          className="hr-button"
          disabled={busy}
          onClick={() => void save(next.id)}
        >
          {busy ? "Salvando…" : `Avançar para ${next.label.toLowerCase()}`}
        </button>
      ) : null}
    </section>
  );
}

function Release({ order, done }: Props) {
  const { busy, error, run } = useDeskAction();
  return (
    <section className="hr-panel ad-act">
      <h2>A peça ficou pronta?</h2>
      <p>
        Libere a cobrança do restante, {formatMoney(order.remaining ?? 0)}. Em
        seguida você envia os dados do Pix, e aí o cliente é avisado.
      </p>
      <Fail text={error} />
      <button
        type="button"
        className="hr-button"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await releaseBalance(order);
            await done();
          })
        }
      >
        {busy ? "Liberando…" : "Liberar o restante"}
      </button>
    </section>
  );
}

function Cashback({ order, done }: Props) {
  const customer = useCustomerRank(order.userId);
  const { busy, error, run } = useDeskAction("coins");
  const [result, setResult] = useState("");
  const base = cashbackBase(order);
  const amount =
    customer.cashback === null
      ? 0
      : Math.round((base * customer.cashback) / 100);
  // Cashback em 0%: pedido avulso não dá Coins.
  if (customer.pending || customer.cashback === 0) return null;
  return (
    <section className="hr-panel ad-act">
      <h2>Coins desta compra</h2>
      {customer.known ? (
        <p>
          Rank {customer.rank}, devolve {customer.cashback ?? 0}% de{" "}
          {formatMoney(base)}, o que foi pago em dinheiro. Vale por 12 meses.
        </p>
      ) : (
        <p>
          O rank deste cliente ainda não está disponível, então vale o
          percentual inicial de {customer.cashback ?? 0}%.
        </p>
      )}
      <strong className="ad-value">
        {amount.toLocaleString("pt-BR")} Coins
      </strong>
      <Fail text={error} />
      {result ? (
        <p className="hr-ok" role="status">
          {result}
        </p>
      ) : (
        <button
          type="button"
          className="hr-button"
          disabled={busy || amount < 1}
          onClick={() =>
            void run(async () => {
              const credit = await grantCashback(order, customer.cashback ?? 0);
              setResult(
                credit.repeated
                  ? "Os Coins deste pedido já tinham sido creditados."
                  : `${credit.credited} Coins no saldo do cliente.`,
              );
              await done();
            })
          }
        >
          {busy ? "Creditando…" : `Creditar ${amount} Coins`}
        </button>
      )}
    </section>
  );
}

/** Devoluções do pedido. As da Stripe entram sozinhas; as outras, por aqui. */
function RefundDesk({ order, done }: Props) {
  const online = useOnlineSettings().data?.payments.some(
    (payment) => payment.quoteId === order.id && payment.status === "paid",
  );
  const [asking, setAsking] = useState(false);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const { busy, error, run } = useDeskAction();
  const left = paidOf(order);
  const amount = parseMoney(value);
  const valid = amount !== null && amount > 0 && amount <= left;
  return (
    <>
      <Refunds orderId={order.id} total={order.refunded} />
      {left > 0 && !asking && (
        <button
          type="button"
          className="hr-link"
          onClick={() => setAsking(true)}
        >
          Registrar devolução
        </button>
      )}
      {left > 0 && asking && (
        <section className="hr-panel ad-act">
          <h2>Registrar devolução</h2>
          <p>
            {online &&
              "Pagamento feito pelo site se devolve na Stripe, e aparece aqui sozinho. "}
            Use este registro só para o que você já devolveu direto, por Pix ou
            dinheiro. Nada é transferido, e o cliente é avisado.
          </p>
          <label>
            Valor devolvido (R$)
            <input
              inputMode="decimal"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
          <label>
            Anotação da equipe
            <input
              maxLength={300}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <p className="hr-note">
            Até {formatMoney(left)}. Devolver tudo encerra o pedido, a não ser
            que a peça já tenha sido enviada.
          </p>
          <Fail text={error} />
          <div className="hr-actions">
            <button
              type="button"
              className="hr-button"
              disabled={busy || !valid}
              onClick={() =>
                void run(async () => {
                  if (amount === null) return;
                  await registerRefund(order.id, amount, note);
                  await done();
                })
              }
            >
              {busy
                ? "Registrando…"
                : valid
                  ? `Registrar ${formatMoney(amount)}`
                  : "Registrar"}
            </button>
            <button
              type="button"
              className="hr-link"
              onClick={() => setAsking(false)}
            >
              Voltar
            </button>
          </div>
        </section>
      )}
    </>
  );
}

function Archive({ order, done }: Props) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const { busy, error, run } = useDeskAction();
  const needsReason = order.canCancel;
  if (!asking) {
    return (
      <button type="button" className="hr-link" onClick={() => setAsking(true)}>
        Encerrar pedido
      </button>
    );
  }
  return (
    <div className="hr-panel" role="group" aria-label="Encerrar pedido">
      <p>
        {needsReason
          ? "Os Coins reservados voltam para o cliente."
          : "O pedido sai do quadro e fica em Encerrados."}
      </p>
      {needsReason && (
        <label>
          Motivo
          <input
            minLength={4}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      )}
      <Fail text={error} />
      <div className="hr-actions">
        <button
          type="button"
          className="hr-button"
          disabled={busy || (needsReason && reason.trim().length < 4)}
          onClick={() =>
            void run(async () => {
              await archiveOrder(order, reason.trim());
              await done();
            })
          }
        >
          Encerrar mesmo assim
        </button>
        <button
          type="button"
          className="hr-link"
          onClick={() => setAsking(false)}
        >
          Manter
        </button>
      </div>
    </div>
  );
}

/** Um pedido inteiro, com a próxima ação sempre em primeiro lugar. */
export function OrderDesk({
  id,
  desk,
  customers,
}: {
  id: string;
  desk: Desk;
  customers: DeskCustomers;
}) {
  const { orders, list, refresh, example } = desk;
  const order = list.find((item) => item.id === id);
  const cover = useCovers(order?.items.map((item) => item.slug) ?? []);
  const back = (
    <Link className="hr-link" to={adminPath("pedidos")}>
      Voltar aos pedidos
    </Link>
  );
  if (orders.isError)
    return <LoadError what="O pedido" retry={() => void orders.refetch()} />;
  if (orders.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando pedido"
      />
    );
  if (!order) {
    return (
      <div className="hr-empty">
        <p>Esse pedido não está entre os mais recentes.</p>
        {back}
      </div>
    );
  }
  const lane = laneOf(order);
  const props = { order, done: refresh };
  const paid = paidOf(order);
  const link = `${window.location.origin}${homeRankOrderPath(order.id)}`;
  const key = `${order.id}-${lane}-${order.chargeSent}`;
  const inShop =
    ["deposit_paid", "fully_paid"].includes(order.paymentStatus ?? "") &&
    lane !== "closed";

  return (
    <article className="ac-detail" data-rank={LANES[lane].rank}>
      {back}
      <header className="ac-detail-top ad-top">
        <Picture src={cover(order.items[0]?.slug)} name={order.title} />
        <div>
          <b className="ac-tag">{laneTag(lane)}</b>
          <h1>{order.title}</h1>
          <p>
            {nameOf(order)}, {age(order.createdAt)}
          </p>
          <div className="hr-actions">
            {order.whatsapp && (
              <a
                className="hr-button"
                href={whatsappLink(order.whatsapp, noticeFor(order, link))}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={20} aria-hidden="true" />
                Avisar no WhatsApp
              </a>
            )}
            <a
              className="hr-link"
              href={`mailto:${order.customerEmail}?subject=${encodeURIComponent(`TONART Studio, pedido ${order.id.slice(0, 8)}`)}&body=${encodeURIComponent(noticeFor(order, link))}`}
            >
              Escrever e-mail
            </a>
          </div>
        </div>
      </header>
      <OnlineProblem orderId={order.id} />
      <Path order={order} />
      <div className="ac-detail-grid">
        <div>
          {order.notes && (
            <blockquote className="ac-reply">
              <p>{order.notes}</p>
              <cite>{nameOf(order)}</cite>
            </blockquote>
          )}
          <section>
            <h2>Pedido</h2>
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
            <dl className="hr-summary">
              <div>
                <dt>Tamanho</dt>
                <dd>{sizeText(order.scale, order.notes)}</dd>
              </div>
              <div>
                <dt>Acabamento</dt>
                <dd>{finishText(order.offer?.finishing ?? order.finishing)}</dd>
              </div>
              <div>
                <dt>Forma de pagamento</dt>
                <dd>{order.isPreorder ? "Entrada e restante" : "Integral"}</dd>
              </div>
              {order.postalCode && (
                <div>
                  <dt>CEP</dt>
                  <dd>
                    {order.postalCode.replace(/^(\d{5})(\d{3})$/, "$1-$2")}
                  </dd>
                </div>
              )}
              <div>
                <dt>Pedido em</dt>
                <dd>{formatDate(order.createdAt)}</dd>
              </div>
              <div>
                <dt>Número</dt>
                <dd>{order.id.slice(0, 8)}</dd>
              </div>
            </dl>
          </section>
          {order.total !== null && (
            <section>
              <h2>Valores</h2>
              <div className="ac-payment">
                <div
                  className="ac-meter"
                  role="img"
                  aria-label={`Recebido ${formatMoney(paid)} de ${formatMoney(order.total)}`}
                >
                  <i
                    style={{
                      width: `${order.total > 0 ? Math.min(100, ((paid + order.coinsUsed) / order.total) * 100) : 0}%`,
                    }}
                  />
                </div>
                <dl>
                  <div>
                    <dt>Recebido</dt>
                    <dd>{formatMoney(paid)}</dd>
                  </div>
                  {order.coinsUsed > 0 && (
                    <div>
                      <dt>Em Coins</dt>
                      <dd>{formatMoney(order.coinsUsed)}</dd>
                    </div>
                  )}
                  {order.refunded ? (
                    <div>
                      <dt>Devolvido</dt>
                      <dd>{formatMoney(order.refunded)}</dd>
                    </div>
                  ) : null}
                  {order.paymentStatus !== "refunded" && (
                    <div>
                      <dt>Falta</dt>
                      <dd>
                        {formatMoney(
                          order.total -
                            order.coinsUsed -
                            paid -
                            (order.refunded ?? 0),
                        )}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Total</dt>
                    <dd>{formatMoney(order.total)}</dd>
                  </div>
                </dl>
              </div>
              {order.responseMessage && (
                <p className="hr-note">
                  Você respondeu: {order.responseMessage}
                </p>
              )}
            </section>
          )}
          <CustomerCard order={order} customers={customers} />
          {(lane === "answer" || lane === "payment") && <Archive {...props} />}
        </div>
        <aside>
          {lane === "answer" && <Answer key={key} {...props} />}
          {(lane === "payment" || lane === "balance") && (
            <Charge key={key} {...props} />
          )}
          {lane === "review" && (
            <Review key={key} {...props} example={example} />
          )}
          {inShop && (
            <Production key={`${order.id}-${order.stage}`} {...props} />
          )}
          {lane === "production" &&
            order.isPreorder &&
            order.paymentStatus === "deposit_paid" && <Release {...props} />}
          {lane === "done" && <Cashback {...props} />}
          {lane === "closed" && <p className="hr-panel">Pedido encerrado.</p>}
          {!example && (paid > 0 || Boolean(order.refunded)) && (
            <RefundDesk key={`${order.id}-${order.refunded}`} {...props} />
          )}
        </aside>
      </div>
    </article>
  );
}

/** Em que ponto o pedido está, do orçamento à entrega. */
function Path({ order }: { order: DeskOrder }) {
  const lane = laneOf(order);
  if (lane === "closed") return null;
  // Quem paga de uma vez não passa pela cobrança do restante.
  const steps = BOARD.filter((step) => step !== "balance" || order.isPreorder);
  const at = steps.indexOf(lane);
  return (
    <ol className="ad-path" aria-label="Andamento do pedido">
      {steps.map((step, index) => (
        <li
          key={step}
          data-state={index < at ? "done" : index === at ? "now" : "next"}
          aria-current={index === at ? "step" : undefined}
        >
          {laneTag(step)}
        </li>
      ))}
    </ol>
  );
}

function CustomerCard({
  order,
  customers,
}: {
  order: DeskOrder;
  customers: DeskCustomers;
}) {
  const customer = useCustomerRank(order.userId);
  const view = customers.views.find(
    (item) => item.customer.id === order.userId,
  );
  const coins = view?.customer.coins?.balance;
  return (
    <section>
      <h2>Cliente</h2>
      <div className="ad-person" data-rank={customer.rank}>
        <b>
          {customer.known
            ? customer.rank
            : nameOf(order).slice(0, 1).toUpperCase()}
        </b>
        <p>
          <Link
            className="hr-link"
            to={homeRankAdminCustomerPath(order.userId)}
          >
            {nameOf(order)}
          </Link>
          <span>{order.customerEmail}</span>
          <span>
            {[
              view && view.orders.length > 1 && `${view.orders.length} pedidos`,
              view && view.paid > 0 && `${formatMoney(view.paid)} pagos`,
              customer.known &&
                customer.pieces > 0 &&
                `${pieceLabel(customer.pieces)} na estante`,
              coins && `${coinText(coins)} Coins`,
            ]
              .filter(Boolean)
              .join(", ") || "Primeiro pedido"}
          </span>
        </p>
      </div>
      {view?.customer.note && (
        <p className="ad-remember">{view.customer.note}</p>
      )}
    </section>
  );
}
