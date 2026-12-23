import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useCovers, type Desk } from "@/hooks/useDesk";
import { BOARD, LANES, laneOf, type DeskOrder, type Lane } from "@/services/admin/desk/order-lanes";
import { LoadError } from "../account/parts";
import { count, OrderTicket } from "./parts";

const VISIBLE = 12;
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Column({ lane, orders, single }: { lane: Lane; orders: DeskOrder[]; single: boolean }) {
  const [limit, setLimit] = useState(VISIBLE);
  const shown = orders.slice(0, limit);
  const cover = useCovers(shown.map((order) => order.items[0]?.slug ?? ""));
  return (
    <section className="ad-column" data-rank={LANES[lane].rank} data-yours={LANES[lane].yours && orders.length > 0} aria-labelledby={`fase-${lane}`}>
      <header>
        <h2 id={`fase-${lane}`}>{LANES[lane].label}</h2>
        <b>{orders.length}</b>
        <p>{LANES[lane].hint}</p>
      </header>
      <div className={single ? "ad-tickets" : "ad-stack"}>
        {shown.map((order) => (
          <OrderTicket key={order.id} order={order} cover={cover(order.items[0]?.slug)} />
        ))}
      </div>
      {orders.length === 0 && <p className="ad-none">Nada aqui</p>}
      {orders.length > limit && (
        <button type="button" className="hr-link" onClick={() => setLimit(limit + 24)}>
          Mostrar mais {Math.min(24, orders.length - limit)}
        </button>
      )}
    </section>
  );
}

/** Quadro com todos os pedidos, na ordem em que eles andam. */
export function OrdersBoard({ desk }: { desk: Desk }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const { orders, list } = desk;
  if (orders.isError) return <LoadError what="A lista de pedidos" retry={() => void orders.refetch()} />;
  if (orders.isPending) return <div className="ac-skeleton" role="status" aria-label="Carregando pedidos" />;

  const chosen = params.get("fase");
  const lane = chosen && chosen in LANES ? (chosen as Lane) : null;
  const words = plain(search).split(/\s+/).filter(Boolean);
  const found = list.filter((order) => {
    const text = plain(`${order.title} ${order.customerName ?? ""} ${order.customerEmail} ${order.id} ${order.trackingCode ?? ""}`);
    return words.every((word) => text.includes(word));
  });
  const lanes: Lane[] = [...BOARD, "closed"];
  const by = new Map(lanes.map((key) => [key, found.filter((order) => laneOf(order) === key)]));
  // Quem espera há mais tempo aparece primeiro, menos nos concluídos.
  for (const [key, rows] of by) {
    rows.sort((a, b) => (key === "done" || key === "closed" ? -1 : 1) * (Date.parse(a.createdAt) - Date.parse(b.createdAt)));
  }
  const show = lane ? [lane] : BOARD;

  return (
    <div className="ad-board">
      <div className="ad-tools">
        <label className="ad-search">
          <span className="sr-only">Buscar pedido</span>
          <input type="search" placeholder="Peça, cliente, número ou rastreio" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <p role="status">{count(found.length, "pedido", "pedidos")}</p>
      </div>
      <div className="hr-chips" role="group" aria-label="Fase do pedido">
        <button type="button" aria-pressed={lane === null} onClick={() => setParams({}, { replace: true })}>
          Quadro inteiro
        </button>
        {lanes.map((key) => (
          <button key={key} type="button" aria-pressed={lane === key} onClick={() => setParams({ fase: key }, { replace: true })}>
            {LANES[key].label} {by.get(key)!.length}
          </button>
        ))}
      </div>
      <div className={lane ? undefined : "ad-columns"} tabIndex={lane ? undefined : 0} role={lane ? undefined : "group"} aria-label={lane ? undefined : "Quadro de pedidos"}>
        {show.map((key) => (
          <Column key={key} lane={key} orders={by.get(key)!} single={lane !== null} />
        ))}
      </div>
    </div>
  );
}
