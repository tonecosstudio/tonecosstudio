import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download } from "lucide-react";
import { homeRankAdminCustomerPath } from "@/config/routes";
import type { DeskCustomers } from "@/hooks/useDeskCustomers";
import {
  COIN_FILTERS,
  CUSTOMER_SORTS,
  CUSTOMER_STATUS,
  customersSheet,
  findCustomers,
  sortCustomers,
  STATUS_ORDER,
  type CoinFilter,
  type CustomerSort,
  type CustomerStatus,
  type CustomerView,
} from "@/services/admin/desk/customers";
import { RANK_ORDER, type RankLetter } from "@/services/collector/rank-points";
import { formatMoney } from "../ranks";
import { LoadError } from "../account/parts";
import {
  age,
  coinText,
  count,
  Empty,
  Figures,
  RankBadge,
  StatusTag,
} from "./parts";
import { adminPath } from "./sections";

const VISIBLE = 40;
const MONTH = 30 * 86_400_000;
const oneOf = <T extends string>(
  value: string | null,
  options: readonly T[],
): T | null => options.find((option) => option === value) ?? null;

function download(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: name,
  });
  link.click();
  URL.revokeObjectURL(url);
}

function Row({ view }: { view: CustomerView }) {
  const { customer } = view;
  const coins = customer.coins;
  return (
    <tr>
      <td>
        <RankBadge rank={view.rank} />
        <span>
          <Link to={homeRankAdminCustomerPath(customer.id)}>{view.label}</Link>
          <span>{customer.name ? customer.email : "Sem nome no cadastro"}</span>
        </span>
      </td>
      <td data-label="Situação">
        <StatusTag status={view.status} />
      </td>
      <td data-label="Pedidos">
        {view.orders.length === 0 ? "Nenhum" : view.orders.length}
        {view.open > 0 && (
          <small>{count(view.open, "aberto", "abertos")}</small>
        )}
      </td>
      <td data-label="Pago">
        {formatMoney(view.paid)}
        {view.owed > 0 && <small>falta {formatMoney(view.owed)}</small>}
      </td>
      <td data-label="Coins">
        {coins ? coinText(coins.balance) : "Na ficha"}
        {coins !== null && coins.expiring > 0 && (
          <small>{coinText(coins.expiring)} vencendo</small>
        )}
      </td>
      <td data-label="Última atividade">{age(view.lastActivity)}</td>
    </tr>
  );
}

/** Todos os clientes, com a situação de cada um. Os filtros ficam no endereço. */
export function CustomersDesk({ customers }: { customers: DeskCustomers }) {
  const { query, views, complete } = customers;
  const [params, setParams] = useSearchParams();
  const [limit, setLimit] = useState(VISIBLE);
  if (query.isError)
    return (
      <LoadError
        what="A lista de clientes"
        retry={() => void query.refetch()}
      />
    );
  if (query.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando clientes"
      />
    );

  const search = params.get("busca") ?? "";
  const status = oneOf<CustomerStatus>(params.get("situacao"), STATUS_ORDER);
  const rank = oneOf<RankLetter>(params.get("rank"), RANK_ORDER);
  const coins =
    oneOf<CoinFilter>(
      params.get("coins"),
      Object.keys(COIN_FILTERS) as CoinFilter[],
    ) ?? "any";
  const sort =
    oneOf<CustomerSort>(
      params.get("ordem"),
      Object.keys(CUSTOMER_SORTS) as CustomerSort[],
    ) ?? "status";
  const set = (key: string, value: string) => {
    setLimit(VISIBLE);
    setParams(
      (current) => {
        if (value) current.set(key, value);
        else current.delete(key);
        return current;
      },
      { replace: true },
    );
  };
  // Os totais de cada situação respeitam os outros filtros.
  const matching = findCustomers(views, { search, status: null, rank, coins });
  const found = sortCustomers(
    status ? matching.filter((view) => view.status === status) : matching,
    sort,
  );
  const filtered = Boolean(search || status || rank || coins !== "any");
  const fresh = views.filter(
    (view) => Date.now() - Date.parse(view.customer.createdAt) < MONTH,
  ).length;
  const buyers = views.filter((view) => view.paid > 0);
  const wallet = views.reduce(
    (sum, view) => sum + (view.customer.coins?.balance ?? 0),
    0,
  );

  return (
    <div className="ad-board">
      <Figures
        items={[
          {
            label: "Clientes",
            value: coinText(views.length),
            note:
              fresh === 0
                ? "Nenhum novo em 30 dias"
                : `${count(fresh, "novo", "novos")} em 30 dias`,
          },
          {
            label: "Já compraram",
            value: coinText(buyers.length),
            note:
              views.length > 0
                ? `${Math.round((buyers.length / views.length) * 100)}% do total`
                : undefined,
          },
          {
            label: "Falta receber",
            value: formatMoney(views.reduce((sum, view) => sum + view.owed, 0)),
            note: `de ${count(views.filter((view) => view.owed > 0).length, "cliente", "clientes")}`,
          },
          ...(complete
            ? [
                {
                  label: "Coins com clientes",
                  value: coinText(wallet),
                  note: `${count(views.filter((view) => (view.customer.coins?.balance ?? 0) > 0).length, "cliente", "clientes")} com saldo`,
                  to: adminPath("coins"),
                },
              ]
            : []),
        ]}
      />
      {!complete && (
        <p className="ad-locked">
          Rank, cidade e Coins ainda aparecem só na ficha de cada cliente. Para
          filtrar por eles, falta aplicar a atualização do banco.
        </p>
      )}
      <div className="ad-tools">
        <label className="ad-search">
          <span className="sr-only">Buscar cliente</span>
          <input
            type="search"
            placeholder="Nome, e-mail, telefone ou cidade"
            value={search}
            onChange={(event) => set("busca", event.target.value)}
          />
        </label>
        {complete && (
          <>
            <select
              aria-label="Rank"
              value={rank ?? ""}
              onChange={(event) => set("rank", event.target.value)}
            >
              <option value="">Rank: todos</option>
              {RANK_ORDER.map((letter) => (
                <option key={letter} value={letter}>
                  Rank {letter}
                </option>
              ))}
            </select>
            <select
              aria-label="Coins"
              value={coins}
              onChange={(event) =>
                set(
                  "coins",
                  event.target.value === "any" ? "" : event.target.value,
                )
              }
            >
              {Object.entries(COIN_FILTERS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </>
        )}
        <select
          aria-label="Ordenar por"
          value={sort}
          onChange={(event) => set("ordem", event.target.value)}
        >
          {Object.entries(CUSTOMER_SORTS)
            .filter(([key]) => complete || key !== "coins")
            .map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
        </select>
      </div>
      <div
        className="ad-segments"
        role="group"
        aria-label="Situação do cliente"
      >
        <button
          type="button"
          aria-pressed={status === null}
          onClick={() => set("situacao", "")}
        >
          <b>{matching.length}</b>
          Todos
        </button>
        {STATUS_ORDER.map((key) => (
          <button
            key={key}
            type="button"
            data-status={key}
            title={CUSTOMER_STATUS[key].hint}
            aria-pressed={status === key}
            onClick={() => set("situacao", key)}
          >
            <b>{matching.filter((view) => view.status === key).length}</b>
            {CUSTOMER_STATUS[key].label}
          </button>
        ))}
      </div>
      {found.length === 0 ? (
        <Empty>
          {filtered
            ? "Nenhum cliente com esses filtros. "
            : "Nenhum cliente cadastrado ainda."}
          {filtered && (
            <button
              type="button"
              className="hr-link"
              onClick={() => setParams({}, { replace: true })}
            >
              Limpar filtros
            </button>
          )}
        </Empty>
      ) : (
        <>
          <table className="ad-table ad-customers">
            <caption className="sr-only">Clientes</caption>
            <thead>
              <tr>
                {[
                  "Cliente",
                  "Situação",
                  "Pedidos",
                  "Pago",
                  "Coins",
                  "Última atividade",
                ].map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {found.slice(0, limit).map((view) => (
                <Row key={view.customer.id} view={view} />
              ))}
            </tbody>
          </table>
          <div className="ad-foot">
            <p role="status">
              {Math.min(limit, found.length)} de{" "}
              {count(found.length, "cliente", "clientes")}
            </p>
            {found.length > limit && (
              <button
                type="button"
                className="hr-button"
                onClick={() => setLimit(limit + VISIBLE)}
              >
                Mostrar mais {Math.min(VISIBLE, found.length - limit)}
              </button>
            )}
            <button
              type="button"
              className="hr-link ad-icon-link"
              onClick={() =>
                download("clientes-tonart.csv", customersSheet(found))
              }
            >
              <Download size={18} aria-hidden="true" />
              Baixar planilha
            </button>
          </div>
        </>
      )}
    </div>
  );
}
