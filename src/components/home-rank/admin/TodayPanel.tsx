import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useCovers, type Desk } from "@/hooks/useDesk";
import { useDeskCollections } from "@/hooks/useDeskCollections";
import { BOARD, chargeOf, LANES, laneOf, paidOf, type Lane } from "@/services/admin/desk/order-lanes";
import { formatMoney } from "../ranks";
import { Block, LoadError } from "../account/parts";
import { urgentGaps } from "./CollectionsDesk";
import { count, Empty, OrderTicket } from "./parts";
import { adminPath } from "./sections";

const TASKS: Partial<Record<Lane, [string, string]>> = {
  review: ["comprovante para conferir", "comprovantes para conferir"],
  answer: ["orçamento para responder", "orçamentos para responder"],
  ship: ["peça paga para enviar", "peças pagas para enviar"],
};

export function TodayPanel({ desk }: { desk: Desk }) {
  const { orders, list, claims, requests } = desk;
  const gaps = urgentGaps(useDeskCollections().list).length;
  const inLane = (lane: Lane) => list.filter((order) => laneOf(order) === lane);
  const unsent = list.filter((order) => ["payment", "balance"].includes(laneOf(order)) && !order.chargeSent);
  const urgent = [...inLane("review"), ...inLane("answer"), ...unsent, ...inLane("ship")].slice(0, 6);
  const cover = useCovers(urgent.map((order) => order.items[0]?.slug ?? ""));
  if (orders.isError) return <LoadError what="O painel" retry={() => void orders.refetch()} />;
  if (orders.isPending) return <div className="ac-skeleton" role="status" aria-label="Carregando pedidos" />;

  const tasks = [
    ...(Object.keys(TASKS) as Lane[]).map((lane) => {
      const total = inLane(lane).length;
      return { total, text: TASKS[lane]![total === 1 ? 0 : 1], to: `${adminPath("pedidos")}?fase=${lane}` };
    }),
    { total: unsent.length, text: unsent.length === 1 ? "cobrança sem Pix enviado" : "cobranças sem Pix enviado", to: adminPath("pedidos") },
    { total: claims.length, text: claims.length === 1 ? "registro de peças antigas" : "registros de peças antigas", to: adminPath("registros") },
    { total: requests.length, text: requests.length === 1 ? "pedido de coleção" : "pedidos de coleção", to: adminPath("registros") },
    { total: gaps, text: gaps === 1 ? "mês de coleção sem personagem" : "meses de coleção sem personagem", to: adminPath("colecoes") },
  ].filter((task) => task.total > 0);
  const waiting = tasks.reduce((sum, task) => sum + task.total, 0);
  const open = list.filter((order) => !["done", "closed", "answer"].includes(laneOf(order)));
  const received = open.reduce((sum, order) => sum + paidOf(order), 0);
  const missing = open.reduce((sum, order) => sum + (order.total ?? 0) - order.coinsUsed - paidOf(order), 0);
  const due = list
    .filter((order) => ["payment", "review", "balance"].includes(laneOf(order)))
    .reduce((sum, order) => sum + (chargeOf(order).amount ?? 0), 0);
  const most = Math.max(1, ...BOARD.map((lane) => inLane(lane).length));

  return (
    <>
      <section className="ad-today">
        <div>
          <strong>{waiting}</strong>
          <h1>{waiting === 0 ? "Tudo em dia" : waiting === 1 ? "coisa esperando você" : "coisas esperando você"}</h1>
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
      <Block title="Comece por aqui" action={<Link className="hr-link" to={adminPath("pedidos")}>Ver todos os pedidos</Link>}>
        {urgent.length === 0 ? (
          <Empty>Nenhum pedido depende de você agora.</Empty>
        ) : (
          <div className="ad-tickets">
            {urgent.map((order) => (
              <OrderTicket key={order.id} order={order} cover={cover(order.items[0]?.slug)} />
            ))}
          </div>
        )}
      </Block>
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
        <Block title="Dinheiro dos pedidos abertos">
          <dl className="ad-money">
            <div>
              <dt>Já recebido</dt>
              <dd>{formatMoney(received)}</dd>
            </div>
            <div>
              <dt>Cobrado agora</dt>
              <dd>{formatMoney(due)}</dd>
            </div>
            <div>
              <dt>Falta receber ao todo</dt>
              <dd>{formatMoney(missing)}</dd>
            </div>
          </dl>
          <p className="hr-note">{count(open.length, "pedido com valor definido", "pedidos com valor definido")}, ainda não entregues.</p>
        </Block>
      </div>
    </>
  );
}
