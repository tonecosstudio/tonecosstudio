import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCovers, type Desk } from "@/hooks/useDesk";
import { homeRankAdminOrderPath } from "@/config/routes";
import { matches, owedOf, waitsForTeam } from "@/services/admin/desk/customers";
import {
  BOARD,
  LANES,
  laneOf,
  type DeskOrder,
  type Lane,
} from "@/services/admin/desk/order-lanes";
import { formatMoney } from "../ranks";
import { LoadError, Picture } from "../account/parts";
import { age, count, Empty, LaneTag, nameOf, OrderTicket } from "./parts";

const VISIBLE = 12;
const TABLE = 50;
const STUCK_DAYS = 7;
const daysOf = (order: DeskOrder) =>
  Math.floor((Date.now() - Date.parse(order.createdAt)) / 86_400_000);
type Sort = "title" | "customer" | "total" | "owed" | "age" | "lane";
const COLUMNS: ReadonlyArray<{ id: Sort; label: string }> = [
  { id: "title", label: "Peça" },
  { id: "customer", label: "Cliente" },
  { id: "total", label: "Valor" },
  { id: "owed", label: "Falta receber" },
  { id: "age", label: "Feito" },
  { id: "lane", label: "Fase" },
];
const STEPS: readonly Lane[] = [...BOARD, "closed"];
const COMPARE: Record<Sort, (a: DeskOrder, b: DeskOrder) => number> = {
  title: (a, b) => a.title.localeCompare(b.title, "pt-BR"),
  customer: (a, b) => nameOf(a).localeCompare(nameOf(b), "pt-BR"),
  total: (a, b) => (b.total ?? -1) - (a.total ?? -1),
  owed: (a, b) => owedOf(b) - owedOf(a),
  age: (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  lane: (a, b) =>
    STEPS.indexOf(laneOf(a)) - STEPS.indexOf(laneOf(b)) ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt),
};

/** Todos os pedidos em linhas, para comparar valores e achar o que está parado. */
function OrderTable({ orders }: { orders: DeskOrder[] }) {
  const [sort, setSort] = useState<{ by: Sort; up: boolean }>({
    by: "lane",
    up: true,
  });
  const [limit, setLimit] = useState(TABLE);
  const rows = [...orders].sort(
    (a, b) => COMPARE[sort.by](a, b) * (sort.up ? 1 : -1),
  );
  const cover = useCovers(
    rows.slice(0, limit).map((order) => order.items[0]?.slug ?? ""),
  );
  if (rows.length === 0) return <Empty>Nenhum pedido aqui.</Empty>;
  return (
    <>
      <table className="ad-table ad-orders">
        <caption className="sr-only">Pedidos</caption>
        <thead>
          <tr>
            {COLUMNS.map(({ id, label }) => (
              <th
                key={id}
                scope="col"
                aria-sort={
                  sort.by === id
                    ? sort.up
                      ? "ascending"
                      : "descending"
                    : undefined
                }
              >
                <button
                  type="button"
                  onClick={() =>
                    setSort({ by: id, up: sort.by === id ? !sort.up : true })
                  }
                >
                  {label}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, limit).map((order) => {
            const lane = laneOf(order);
            const owed = owedOf(order);
            const stuck = waitsForTeam(order) && daysOf(order) >= STUCK_DAYS;
            return (
              <tr key={order.id} data-rank={LANES[lane].rank}>
                <td>
                  <Picture
                    src={cover(order.items[0]?.slug)}
                    name={order.title}
                  />
                  <span>
                    <Link to={homeRankAdminOrderPath(order.id)}>
                      {order.title}
                    </Link>
                    <span>Número {order.id.slice(0, 8)}</span>
                  </span>
                </td>
                <td data-label="Cliente">{nameOf(order)}</td>
                <td data-label="Valor">
                  {order.total === null
                    ? "Sem valor"
                    : formatMoney(order.total)}
                </td>
                <td data-label="Falta receber">
                  {order.total === null
                    ? "A definir"
                    : owed === 0
                      ? "Nada"
                      : formatMoney(owed)}
                </td>
                <td data-label="Feito">
                  {age(order.createdAt)}
                  {stuck && <small data-late="true">parado com você</small>}
                </td>
                <td data-label="Fase">
                  <LaneTag lane={lane} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > limit && (
        <button
          type="button"
          className="hr-button ad-start"
          onClick={() => setLimit(limit + TABLE)}
        >
          Mostrar mais {Math.min(TABLE, rows.length - limit)}
        </button>
      )}
    </>
  );
}

function Column({ lane, orders }: { lane: Lane; orders: DeskOrder[] }) {
  const [limit, setLimit] = useState(VISIBLE);
  const shown = orders.slice(0, limit);
  const cover = useCovers(shown.map((order) => order.items[0]?.slug ?? ""));
  return (
    <section
      className="ad-column"
      data-rank={LANES[lane].rank}
      data-yours={LANES[lane].yours && orders.length > 0}
      aria-labelledby={`fase-${lane}`}
    >
      <header>
        <h2 id={`fase-${lane}`}>{LANES[lane].label}</h2>
        <b>{orders.length}</b>
        <p>{LANES[lane].hint}</p>
      </header>
      <div className="ad-stack">
        {shown.map((order) => (
          <OrderTicket
            key={order.id}
            order={order}
            cover={cover(order.items[0]?.slug)}
          />
        ))}
      </div>
      {orders.length === 0 && <p className="ad-none">Nada aqui</p>}
      {orders.length > limit && (
        <button
          type="button"
          className="hr-link"
          onClick={() => setLimit(limit + 24)}
        >
          Mostrar mais {Math.min(24, orders.length - limit)}
        </button>
      )}
    </section>
  );
}

/** Quadro com todos os pedidos, na ordem em que eles andam. */
export function OrdersBoard({ desk }: { desk: Desk }) {
  const [params, setParams] = useSearchParams();
  const { orders, list } = desk;
  if (orders.isError)
    return (
      <LoadError
        what="A lista de pedidos"
        retry={() => void orders.refetch()}
      />
    );
  if (orders.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando pedidos"
      />
    );

  const chosen = params.get("fase");
  const lane = chosen && chosen in LANES ? (chosen as Lane) : null;
  // Escolher uma fase já leva para a lista, que é onde dá para comparar.
  const table = lane !== null || params.get("ver") === "lista";
  const search = params.get("busca") ?? "";
  const set = (next: Record<string, string>) =>
    setParams(
      Object.fromEntries(
        Object.entries({ ...(search && { busca: search }), ...next }).filter(
          ([, value]) => value,
        ),
      ),
      { replace: true },
    );
  const found = search.trim()
    ? list.filter((order) =>
        matches(
          `${order.title} ${nameOf(order)} ${order.customerEmail} ${order.id} ${order.trackingCode ?? ""}`,
          search,
        ),
      )
    : list;
  const by = new Map(
    STEPS.map((key) => [key, found.filter((order) => laneOf(order) === key)]),
  );
  // Quem espera há mais tempo aparece primeiro, menos nos concluídos.
  for (const [key, rows] of by)
    rows.sort((a, b) => COMPARE.age(a, b) * (key === "done" ? -1 : 1));
  const openOnes = found.filter(
    (order) => !["done", "closed"].includes(laneOf(order)),
  );

  return (
    <div className="ad-board">
      <div className="ad-tools">
        <div
          className="hr-modes ad-view"
          role="group"
          aria-label="Como ver os pedidos"
        >
          <button type="button" aria-pressed={!table} onClick={() => set({})}>
            Quadro
          </button>
          <button
            type="button"
            aria-pressed={table}
            onClick={() => set({ ver: "lista" })}
          >
            Lista
          </button>
        </div>
        <label className="ad-search">
          <span className="sr-only">Buscar pedido</span>
          <input
            type="search"
            placeholder="Peça, cliente, número ou rastreio"
            value={search}
            onChange={(event) =>
              set({
                busca: event.target.value,
                ver: table ? "lista" : "",
                fase: lane ?? "",
              })
            }
          />
        </label>
        <p role="status">
          {count(openOnes.length, "aberto", "abertos")}, faltam{" "}
          {formatMoney(openOnes.reduce((sum, order) => sum + owedOf(order), 0))}
        </p>
      </div>
      {table ? (
        <>
          <div className="hr-chips" role="group" aria-label="Fase do pedido">
            <button
              type="button"
              aria-pressed={lane === null}
              onClick={() => set({ ver: "lista" })}
            >
              Todos {found.length}
            </button>
            {STEPS.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={lane === key}
                onClick={() => set({ fase: key })}
              >
                {LANES[key].label} {by.get(key)!.length}
              </button>
            ))}
          </div>
          <OrderTable
            key={lane ?? "todos"}
            orders={lane ? by.get(lane)! : found}
          />
        </>
      ) : (
        <div
          className="ad-columns"
          tabIndex={0}
          role="group"
          aria-label="Quadro de pedidos"
        >
          {BOARD.map((key) => (
            <Column key={key} lane={key} orders={by.get(key)!} />
          ))}
        </div>
      )}
    </div>
  );
}
