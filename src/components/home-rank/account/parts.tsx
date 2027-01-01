import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { homeRankOrderPath } from "@/config/routes";
import type { AccountData } from "@/hooks/useAccountData";
import type { RealTonecosAccountOrder } from "@/services/account/tonart-real-account";
import { formatMoney } from "../ranks";
import { ORDER_STEPS, orderView } from "./order-status";

export const formatDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(
    "pt-BR",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  );

export function Block({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`ac-block ${className}`}>
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Picture({ src, name }: { src: string | null; name: string }) {
  return (
    <div className="ac-picture" data-empty={!src}>
      {src ? (
        <CanonicalCatalogImage
          src={src}
          alt=""
          imageClassName="h-full w-full object-cover"
          fallbackLabel=""
        />
      ) : (
        <span aria-hidden="true">{name.slice(0, 1)}</span>
      )}
    </div>
  );
}

export function LoadError({
  what,
  retry,
}: {
  what: string;
  retry: () => void;
}) {
  return (
    <p className="ac-fail" role="alert">
      {what} não carregou agora.{" "}
      <button type="button" className="hr-link" onClick={retry}>
        Tentar de novo
      </button>
    </p>
  );
}

export function Tracker({ step }: { step: number }) {
  return (
    <ol className="ac-tracker" aria-label={`Etapa atual: ${ORDER_STEPS[step]}`}>
      {ORDER_STEPS.map((label, index) => (
        <li
          key={label}
          data-state={index < step ? "done" : index === step ? "now" : "next"}
          aria-current={index === step ? "step" : undefined}
        >
          <i aria-hidden="true">
            {index < step && <Check size={14} strokeWidth={4} />}
          </i>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}

function Payment({ order }: { order: RealTonecosAccountOrder }) {
  if (order.quotedAmount === null || order.paymentStatus === "refunded")
    return null;
  if (order.paymentStatus === "fully_paid")
    return (
      <p className="ac-paid">
        <Check size={20} strokeWidth={3} aria-hidden="true" />
        Tudo pago: {formatMoney(order.quotedAmount)}
      </p>
    );
  const total = order.quotedAmount;
  const paid =
    order.paymentStatus === "deposit_paid" ? (order.depositAmount ?? 0) : 0;
  return (
    <div className="ac-payment">
      <div
        className="ac-meter"
        role="img"
        aria-label={`Pago ${formatMoney(paid)} de ${formatMoney(total)}`}
      >
        <i
          style={{
            width: `${total > 0 ? Math.min(100, (paid / total) * 100) : 0}%`,
          }}
        />
      </div>
      <dl>
        <div>
          <dt>Pago</dt>
          <dd>{formatMoney(paid)}</dd>
        </div>
        <div>
          <dt>
            {paid === 0 && order.depositAmount
              ? "Entrada para reservar"
              : "Falta pagar"}
          </dt>
          <dd>
            {formatMoney(
              paid === 0 && order.depositAmount
                ? order.depositAmount
                : total - paid,
            )}
          </dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{formatMoney(total)}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Pedido completo: foto, etapa de produção, pagamento e rastreio. */
export function OrderCard({
  order,
  data,
  heading: Heading = "h3",
}: {
  order: RealTonecosAccountOrder;
  data: AccountData;
  /** Na lista de pedidos não há título de bloco acima: o nome é um `h2`. */
  heading?: "h2" | "h3";
}) {
  const view = orderView(order);
  return (
    <article className="ac-order" data-waiting={view.waitingCustomer}>
      <Picture src={data.orderCover(order.id)} name={order.modelSummary} />
      <div className="ac-order-body">
        <header>
          <div>
            <Heading>{order.modelSummary}</Heading>
            <p>Pedido de {formatDate(order.createdAt)}</p>
          </div>
          <b className="ac-tag">{view.label}</b>
        </header>
        {view.step !== null && <Tracker step={view.step} />}
        <p className="ac-order-text">{view.text}</p>
        <Payment order={order} />
        {order.trackingCode && (
          <p className="ac-tracking">
            Rastreio{order.trackingCarrier ? ` ${order.trackingCarrier}` : ""}:{" "}
            <b>{order.trackingCode}</b>
          </p>
        )}
        <Link
          className={view.waitingCustomer ? "hr-button" : "hr-link"}
          to={homeRankOrderPath(order.id)}
        >
          {view.waitingCustomer ? "Ver orçamento e reservar" : "Ver o pedido"}
        </Link>
      </div>
    </article>
  );
}
