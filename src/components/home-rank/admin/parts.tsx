import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { homeRankAdminOrderPath } from "@/config/routes";
import {
  CUSTOMER_STATUS,
  type CustomerStatus,
} from "@/services/admin/desk/customers";
import type { RankLetter } from "@/services/collector/rank-points";
import {
  chargeOf,
  LANES,
  laneOf,
  laneTag,
  STAGES,
  type DeskOrder,
  type Lane,
} from "@/services/admin/desk/order-lanes";
import { formatMoney } from "../ranks";
import { Picture } from "../account/parts";

export const nameOf = (
  order: Pick<DeskOrder, "customerName" | "customerEmail">,
) => order.customerName || order.customerEmail;

export function age(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days < 1 ? "hoje" : days === 1 ? "ontem" : `há ${days} dias`;
}

export const count = (value: number, one: string, many: string) =>
  `${value.toLocaleString("pt-BR")} ${value === 1 ? one : many}`;

/** O valor que importa em cada fase. */
function amountOf(order: DeskOrder, lane: Lane): string {
  if (lane === "answer") return "Sem valor";
  const charge = chargeOf(order);
  if (lane === "payment" || lane === "review")
    return charge.amount === null
      ? ""
      : `${charge.type === "deposit" ? "Entrada" : charge.type === "final" ? "Restante" : "Total"} ${formatMoney(charge.amount)}`;
  if (lane === "balance") return `Falta ${formatMoney(order.remaining ?? 0)}`;
  return order.total === null ? "" : formatMoney(order.total);
}

export function OrderTicket({
  order,
  cover,
}: {
  order: DeskOrder;
  cover: string | null;
}) {
  const lane = laneOf(order);
  const stage = STAGES.find((item) => item.id === order.stage);
  const detail =
    lane === "payment"
      ? order.voucherRejection
        ? "Comprovante recusado"
        : order.payOnline
          ? "Pode pagar pelo site"
          : order.chargeSent
            ? "Dados enviados"
            : "Falta enviar o Pix"
      : lane === "balance"
        ? order.payOnline
          ? "Pode pagar pelo site"
          : order.chargeSent
            ? "Cobrança enviada"
            : "Falta enviar o Pix"
        : (lane === "production" || lane === "ship") && stage
          ? stage.label
          : null;
  return (
    <Link
      className="ad-ticket"
      data-rank={LANES[lane].rank}
      to={homeRankAdminOrderPath(order.id)}
    >
      <Picture src={cover} name={order.title} />
      <span>
        <strong>{order.title}</strong>
        <span>{nameOf(order)}</span>
        <span>
          <b>{amountOf(order, lane)}</b> {age(order.createdAt)}
        </span>
        {detail && <em>{detail}</em>}
      </span>
    </Link>
  );
}

/** Números que resumem a tela, lado a lado. */
export function Figures({
  items,
}: {
  items: Array<{ label: string; value: string; note?: string; to?: string }>;
}) {
  return (
    <dl className="ad-figures">
      {items.map((item) => (
        <div key={item.label}>
          <dt>
            {item.to ? <Link to={item.to}>{item.label}</Link> : item.label}
          </dt>
          <dd>{item.value}</dd>
          {item.note && <dd>{item.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export const StatusTag = ({ status }: { status: CustomerStatus }) => (
  <b className="ad-status" data-status={status}>
    {CUSTOMER_STATUS[status].label}
  </b>
);

export const LaneTag = ({ lane }: { lane: Lane }) => (
  <b className="ad-status" data-rank={LANES[lane].rank}>
    {laneTag(lane)}
  </b>
);

export const RankBadge = ({ rank }: { rank: RankLetter | null }) => (
  <b
    className="ad-rank"
    data-rank={rank ?? "E"}
    data-unknown={rank === null}
    role="img"
    aria-label={rank ? `Rank ${rank}` : "Rank ainda não calculado"}
  >
    {rank ?? "?"}
  </b>
);

export const coinText = (value: number) => value.toLocaleString("pt-BR");

export function Empty({ children }: { children: ReactNode }) {
  return <p className="ad-empty">{children}</p>;
}

export function Fail({ text }: { text: string }) {
  return text ? (
    <p className="hr-error" role="alert">
      {text}
    </p>
  ) : null;
}
