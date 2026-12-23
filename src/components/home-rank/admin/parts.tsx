import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { homeRankAdminOrderPath } from "@/config/routes";
import { chargeOf, LANES, laneOf, STAGES, type DeskOrder, type Lane } from "@/services/admin/desk/order-lanes";
import { formatMoney } from "../ranks";
import { Picture } from "../account/parts";

export const nameOf = (order: Pick<DeskOrder, "customerName" | "customerEmail">) => order.customerName || order.customerEmail;

export function age(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days < 1 ? "hoje" : days === 1 ? "ontem" : `há ${days} dias`;
}

export const count = (value: number, one: string, many: string) => `${value.toLocaleString("pt-BR")} ${value === 1 ? one : many}`;

/** O valor que importa em cada fase. */
function amountOf(order: DeskOrder, lane: Lane): string {
  if (lane === "answer") return "Sem valor";
  const charge = chargeOf(order);
  if (lane === "payment" || lane === "review") return charge.amount === null ? "" : `${charge.type === "deposit" ? "Entrada" : charge.type === "final" ? "Restante" : "Total"} ${formatMoney(charge.amount)}`;
  if (lane === "balance") return `Falta ${formatMoney(order.remaining ?? 0)}`;
  return order.total === null ? "" : formatMoney(order.total);
}

export function OrderTicket({ order, cover }: { order: DeskOrder; cover: string | null }) {
  const lane = laneOf(order);
  const stage = STAGES.find((item) => item.id === order.stage);
  const detail =
    lane === "payment"
      ? order.voucherRejection
        ? "Comprovante recusado"
        : order.chargeSent
          ? "Dados enviados"
          : "Falta enviar o Pix"
      : lane === "balance"
        ? order.chargeSent
          ? "Cobrança enviada"
          : "Falta enviar o Pix"
        : (lane === "production" || lane === "ship") && stage
          ? stage.label
          : null;
  return (
    <Link className="ad-ticket" data-rank={LANES[lane].rank} to={homeRankAdminOrderPath(order.id)}>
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
