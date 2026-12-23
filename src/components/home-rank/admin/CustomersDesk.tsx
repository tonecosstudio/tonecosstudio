import { useDeferredValue, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { homeRankAdminOrderPath } from "@/config/routes";
import { useCustomerRank, type Desk } from "@/hooks/useDesk";
import { loadCustomers } from "@/services/admin/desk/desk-service";
import { LANES, laneOf, laneTag, paidOf, whatsappLink } from "@/services/admin/desk/order-lanes";
import type { TonartAdminDirectoryProfile } from "@/services/admin/overview/tonart-admin-profiles-service";
import { formatMoney, pieceLabel } from "../ranks";
import { formatDate, LoadError } from "../account/parts";
import { CreditCoins } from "./CreditCoins";
import { count, Empty } from "./parts";

const PAGE = 25;

function Customer({ customer, desk }: { customer: TonartAdminDirectoryProfile; desk: Desk }) {
  const rank = useCustomerRank(customer.id);
  const orders = desk.list.filter((order) => order.userId === customer.id);
  const paid = orders.reduce((sum, order) => sum + paidOf(order), 0);
  const phone = customer.whatsapp || customer.phone;
  return (
    <div className="ad-file" data-rank={rank.rank}>
      <div className="ad-file-top">
        <b>{rank.known ? rank.rank : "?"}</b>
        <dl>
          <div>
            <dt>Estante</dt>
            <dd>{rank.known ? pieceLabel(rank.pieces) : "Indisponível"}</dd>
          </div>
          <div>
            <dt>Pago em pedidos</dt>
            <dd>{formatMoney(paid)}</dd>
          </div>
          <div>
            <dt>Cadastro</dt>
            <dd>{customer.profileCompletion}% completo</dd>
          </div>
          <div>
            <dt>Cliente desde</dt>
            <dd>{formatDate(customer.createdAt)}</dd>
          </div>
        </dl>
      </div>
      <div className="hr-actions">
        {phone && (
          <a className="hr-button" href={whatsappLink(phone, `Oi${customer.fullName ? `, ${customer.fullName.split(" ")[0]}` : ""}! Aqui é da Tonart.`)} target="_blank" rel="noreferrer">
            Chamar no WhatsApp
          </a>
        )}
        <a className="hr-link" href={`mailto:${customer.email}`}>
          {customer.email}
        </a>
      </div>
      {orders.length > 0 && (
        <ul className="hr-list">
          {orders.map((order) => (
            <li key={order.id} data-rank={LANES[laneOf(order)].rank}>
              <div>
                <Link className="hr-link" to={homeRankAdminOrderPath(order.id)}>
                  {order.title}
                </Link>
                <span>{order.total === null ? "Sem valor ainda" : formatMoney(order.total)}</span>
              </div>
              <b>{laneTag(laneOf(order))}</b>
            </li>
          ))}
        </ul>
      )}
      <h3>Creditar Coins</h3>
      <CreditCoins customer={customer} done={desk.refresh} />
    </div>
  );
}

export function CustomersDesk({ desk }: { desk: Desk }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const query = useDeferredValue(search.trim());
  const open = params.get("cliente");
  const customers = useQuery({
    queryKey: ["desk-customers", query, page],
    queryFn: () => loadCustomers(query, page * PAGE),
    placeholderData: keepPreviousData,
    retry: false,
  });
  if (customers.isError) return <LoadError what="A lista de clientes" retry={() => void customers.refetch()} />;
  const data = customers.data;
  const pages = Math.ceil((data?.total ?? 0) / PAGE);
  return (
    <div className="ad-board">
      <div className="ad-tools">
        <label className="ad-search">
          <span className="sr-only">Buscar cliente</span>
          <input
            type="search"
            placeholder="Nome ou e-mail"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
          />
        </label>
        <p role="status">{data ? count(data.total, "cliente", "clientes") : "Carregando…"}</p>
      </div>
      {data?.rows.length === 0 && <Empty>Ninguém com esse nome ou e-mail.</Empty>}
      <ul className="ad-people">
        {data?.rows.map((customer) => {
          const active = customer.id === open;
          const total = desk.list.filter((order) => order.userId === customer.id).length;
          return (
            <li key={customer.id}>
              <button type="button" aria-expanded={active} onClick={() => setParams(active ? {} : { cliente: customer.id }, { replace: true })}>
                <strong>{customer.fullName || customer.email}</strong>
                <span>{customer.fullName ? customer.email : "Sem nome no cadastro"}</span>
                <span>{total === 0 ? "Sem pedidos" : count(total, "pedido", "pedidos")}</span>
              </button>
              {active && <Customer customer={customer} desk={desk} />}
            </li>
          );
        })}
      </ul>
      {pages > 1 && (
        <nav className="hr-actions" aria-label="Páginas de clientes">
          <button type="button" className="hr-button" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Anterior
          </button>
          <span>
            {page + 1} de {pages}
          </span>
          <button type="button" className="hr-button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
            Próxima
          </button>
        </nav>
      )}
    </div>
  );
}
