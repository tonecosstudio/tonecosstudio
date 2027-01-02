import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useCovers, type Desk } from "@/hooks/useDesk";
import type { DeskCustomers } from "@/hooks/useDeskCustomers";
import {
  useDeskCollections,
  useDeskDeliveries,
} from "@/hooks/useDeskCollections";
import { usePastSales } from "@/hooks/usePastSales";
import { pastGroupOf, type PastGroup } from "@/services/admin/desk/past-sales";
import {
  collectionMoney,
  toMake,
} from "@/services/admin/desk/collection-money";
import { owedOf } from "@/services/admin/desk/customers";
import {
  BOARD,
  chargeOf,
  LANES,
  laneOf,
  paidOf,
  type DeskOrder,
  type Lane,
} from "@/services/admin/desk/order-lanes";
import { monthOf } from "@/services/collections/collection-calendar";
import { formatMoney } from "../ranks";
import { Block, LoadError } from "../account/parts";
import { urgentGaps } from "./CollectionsDesk";
import { coinText, count, Empty, Figures, OrderTicket } from "./parts";
import { adminPath } from "./sections";

const TASKS: Partial<Record<Lane, [string, string]>> = {
  review: ["comprovante para conferir", "comprovantes para conferir"],
  answer: ["orçamento para responder", "orçamentos para responder"],
  ship: ["peça paga para enviar", "peças pagas para enviar"],
};

const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "short" });

/** Quantos pedidos entraram em cada um dos últimos seis meses. */
function Months({ orders }: { orders: DeskOrder[] }) {
  const now = new Date();
  const months = Array.from(
    { length: 6 },
    (_, index) => new Date(now.getFullYear(), now.getMonth() - 5 + index, 1),
  );
  const totals = months.map(
    (month) =>
      orders.filter(
        (order) =>
          new Date(order.createdAt).getFullYear() === month.getFullYear() &&
          new Date(order.createdAt).getMonth() === month.getMonth(),
      ).length,
  );
  const most = Math.max(1, ...totals);
  return (
    <ol className="ad-bars">
      {months.map((month, index) => (
        <li key={month.getTime()}>
          <div>
            <b>{totals[index]}</b>
            <i
              style={{
                height: `calc((100% - 2rem) * ${totals[index] / most})`,
              }}
            />
          </div>
          <span>{monthLabel.format(month).replace(".", "")}</span>
        </li>
      ))}
    </ol>
  );
}

/** O que ficou aberto de antes do site. Some quando não houver nada. */
function PastPending() {
  const { views } = usePastSales();
  const orders = views.flatMap((view) => view.orders);
  const inGroup = (group: PastGroup) =>
    orders.filter((order) => pastGroupOf(order.status) === group).length;
  const items = [
    {
      label: "Com reclamação",
      value: count(
        views.filter((view) => view.customer.problem).length,
        "cliente",
        "clientes",
      ),
      to: `${adminPath("antigas")}?situacao=problem&ordem=oldest`,
    },
    {
      label: "Falta entregar",
      value: count(inGroup("to_deliver"), "pedido", "pedidos"),
      to: `${adminPath("antigas")}?situacao=to_deliver&ordem=oldest`,
    },
    {
      label: "Falta confirmar",
      value: count(inGroup("shipped"), "pedido", "pedidos"),
      to: `${adminPath("antigas")}?situacao=shipped&ordem=oldest`,
    },
  ].filter((item) => !item.value.startsWith("0 "));
  return items.length === 0 ? null : (
    <Block title="Vendas antigas em aberto">
      <Figures items={items} />
    </Block>
  );
}

export function TodayPanel({
  desk,
  customers,
}: {
  desk: Desk;
  customers: DeskCustomers;
}) {
  const { orders, list, claims, requests } = desk;
  const gaps = urgentGaps(useDeskCollections().list).length;
  const deliveries = useDeskDeliveries();
  const plans = collectionMoney(deliveries);
  const toShip = deliveries.filter(
    (item) => toMake(item) && item.month <= monthOf(new Date()),
  ).length;
  const inLane = (lane: Lane) => list.filter((order) => laneOf(order) === lane);
  const unsent = list.filter(
    (order) =>
      ["payment", "balance"].includes(laneOf(order)) && !order.chargeSent,
  );
  const { views, complete } = customers;
  const urgent = [
    ...inLane("review"),
    ...inLane("answer"),
    ...unsent,
    ...inLane("ship"),
  ].slice(0, 6);
  const cover = useCovers(urgent.map((order) => order.items[0]?.slug ?? ""));
  if (orders.isError)
    return <LoadError what="O painel" retry={() => void orders.refetch()} />;
  if (orders.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando pedidos"
      />
    );

  const tasks = [
    ...(Object.keys(TASKS) as Lane[]).map((lane) => {
      const total = inLane(lane).length;
      return {
        total,
        text: TASKS[lane]![total === 1 ? 0 : 1],
        to: `${adminPath("pedidos")}?fase=${lane}`,
      };
    }),
    {
      total: unsent.length,
      text:
        unsent.length === 1
          ? "cobrança sem Pix enviado"
          : "cobranças sem Pix enviado",
      to: adminPath("pedidos"),
    },
    {
      total: claims.length,
      text:
        claims.length === 1
          ? "registro de peças antigas"
          : "registros de peças antigas",
      to: adminPath("registros"),
    },
    {
      total: requests.length,
      text: requests.length === 1 ? "pedido de coleção" : "pedidos de coleção",
      to: adminPath("registros"),
    },
    {
      total: plans.due.subscriptions,
      text:
        plans.due.subscriptions === 1
          ? "assinatura para cobrar"
          : "assinaturas para cobrar",
      to: `${adminPath("colecoes")}?ver=mes`,
    },
    {
      total: toShip,
      text:
        toShip === 1
          ? "peça de coleção para enviar neste mês"
          : "peças de coleção para enviar neste mês",
      to: `${adminPath("colecoes")}?ver=mes`,
    },
    {
      total: gaps,
      text:
        gaps === 1
          ? "mês de coleção sem personagem"
          : "meses de coleção sem personagem",
      to: adminPath("colecoes"),
    },
  ].filter((task) => task.total > 0);
  const waiting = tasks.reduce((sum, task) => sum + task.total, 0);
  const open = list.filter(
    (order) => !["done", "closed", "answer"].includes(laneOf(order)),
  );
  const paid = list.filter(
    (order) => laneOf(order) !== "closed" && paidOf(order) > 0,
  );
  const received = paid.reduce(
    (sum, order) => sum + paidOf(order),
    plans.received,
  );
  const missing = open.reduce((sum, order) => sum + owedOf(order), plans.owed);
  const fresh = views.filter(
    (view) =>
      Date.now() - Date.parse(view.customer.createdAt) < 30 * 86_400_000,
  ).length;
  const expiring = views.filter(
    (view) => (view.customer.coins?.expiring ?? 0) > 0,
  );
  const due = list
    .filter((order) => ["payment", "review", "balance"].includes(laneOf(order)))
    .reduce(
      (sum, order) => sum + (chargeOf(order).amount ?? 0),
      plans.due.amount,
    );
  const most = Math.max(1, ...BOARD.map((lane) => inLane(lane).length));

  return (
    <>
      <section className="ad-today">
        <div>
          <strong>{waiting}</strong>
          <h1>
            {waiting === 0
              ? "Tudo em dia"
              : waiting === 1
                ? "coisa esperando você"
                : "coisas esperando você"}
          </h1>
        </div>
        {tasks.length > 0 && (
          <ul>
            {tasks.map((task) => (
              <li key={task.text}>
                <Link to={task.to}>
                  <b>{task.total}</b>
                  {task.text}
                  <ChevronRight size={22} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Figures
        items={[
          {
            label: "Já recebido",
            value: formatMoney(received),
            note: `de ${count(paid.length, "pedido", "pedidos")}${plans.payers > 0 ? ` e ${count(plans.payers, "assinatura", "assinaturas")}` : ""}`,
            to: `${adminPath("pedidos")}?ver=lista`,
          },
          {
            label: "Falta receber",
            value: formatMoney(missing),
            note: `${formatMoney(due)} cobrados agora`,
            to: `${adminPath("clientes")}?situacao=paying`,
          },
          {
            label: "Clientes",
            value: count(views.length, "pessoa", "pessoas"),
            note:
              fresh === 0
                ? "Nenhum novo em 30 dias"
                : `${count(fresh, "novo", "novos")} em 30 dias`,
            to: adminPath("clientes"),
          },
          ...(complete
            ? [
                {
                  label: "Coins vencendo",
                  value: coinText(
                    expiring.reduce(
                      (sum, view) => sum + view.customer.coins!.expiring,
                      0,
                    ),
                  ),
                  note:
                    expiring.length === 0
                      ? "Nenhum em 30 dias"
                      : `de ${count(expiring.length, "cliente", "clientes")} em 30 dias`,
                  to: `${adminPath("clientes")}?coins=expiring`,
                },
              ]
            : []),
        ]}
      />
      <Block
        title="Comece por aqui"
        action={
          <Link className="hr-link" to={adminPath("pedidos")}>
            Ver todos os pedidos
          </Link>
        }
      >
        {urgent.length === 0 ? (
          <Empty>Nenhum pedido depende de você agora.</Empty>
        ) : (
          <div className="ad-tickets">
            {urgent.map((order) => (
              <OrderTicket
                key={order.id}
                order={order}
                cover={cover(order.items[0]?.slug)}
              />
            ))}
          </div>
        )}
      </Block>
      <PastPending />
      <div className="ac-pair">
        <Block title="Onde estão os pedidos">
          <ul className="ad-lanes">
            {BOARD.map((lane) => {
              const total = inLane(lane).length;
              return (
                <li key={lane}>
                  <Link to={`${adminPath("pedidos")}?fase=${lane}`}>
                    <span>{LANES[lane].label}</span>
                    <i>
                      <i style={{ width: `${(total / most) * 100}%` }} />
                    </i>
                    <b>{total}</b>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Block>
        <Block title="Pedidos por mês">
          <Months orders={list} />
        </Block>
      </div>
    </>
  );
}
