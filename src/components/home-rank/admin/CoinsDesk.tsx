import { useState } from "react";
import { Link } from "react-router-dom";
import { homeRankAdminCustomerPath } from "@/config/routes";
import type { Desk } from "@/hooks/useDesk";
import type { DeskCustomers } from "@/hooks/useDeskCustomers";
import { findCustomers, sortCustomers } from "@/services/admin/desk/customers";
import { laneOf } from "@/services/admin/desk/order-lanes";
import { Block, formatDate, LoadError } from "../account/parts";
import { CoinLedger } from "./CoinLedger";
import { CreditCoins } from "./CreditCoins";
import { coinText, count, Empty, Figures, RankBadge } from "./parts";
import { adminPath } from "./sections";

const TOP = 8;

function Credit({ desk, customers }: { desk: Desk; customers: DeskCustomers }) {
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const query = search.trim();
  const found =
    query.length < 2
      ? []
      : findCustomers(customers.views, {
          search: query,
          status: null,
          rank: null,
          coins: "any",
        });
  const view = customers.views.find((item) => item.customer.id === chosen);
  return (
    <div className="ad-stack">
      {view ? (
        <>
          <p className="ad-chosen">
            <span>
              <strong>{view.label}</strong>
              {view.customer.coins
                ? `Tem ${coinText(view.customer.coins.balance)} Coins`
                : view.customer.email}
            </span>
            <button
              type="button"
              className="hr-link"
              onClick={() => setChosen(null)}
            >
              Trocar
            </button>
          </p>
          <CreditCoins
            key={view.customer.id}
            customer={view.customer}
            done={desk.refresh}
          />
        </>
      ) : (
        <>
          <label className="ad-search">
            <span>Para quem?</span>
            <input
              type="search"
              placeholder="Nome ou e-mail do cliente"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          {query.length >= 2 && found.length === 0 && (
            <Empty>Ninguém com esse nome ou e-mail.</Empty>
          )}
          <ul className="ad-pick">
            {found.slice(0, 6).map(({ customer, label }) => (
              <li key={customer.id}>
                <button type="button" onClick={() => setChosen(customer.id)}>
                  <strong>{label}</strong>
                  <span>{customer.email}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Holders({ customers }: { customers: DeskCustomers }) {
  const holders = sortCustomers(
    findCustomers(customers.views, {
      search: "",
      status: null,
      rank: null,
      coins: "with",
    }),
    "coins",
  );
  const most = holders[0]?.customer.coins?.balance ?? 1;
  return (
    <Block
      title="Quem tem mais"
      action={
        <Link
          className="hr-link"
          to={`${adminPath("clientes")}?coins=with&ordem=coins`}
        >
          Ver todos
        </Link>
      }
    >
      {holders.length === 0 ? (
        <Empty>Nenhum cliente com saldo.</Empty>
      ) : (
        <ol className="ad-holders">
          {holders.slice(0, TOP).map((view) => {
            const coins = view.customer.coins!;
            return (
              <li key={view.customer.id}>
                <RankBadge rank={view.rank} />
                <span>
                  <Link to={homeRankAdminCustomerPath(view.customer.id)}>
                    {view.label}
                  </Link>
                  <i>
                    <i style={{ width: `${(coins.balance / most) * 100}%` }} />
                  </i>
                  {coins.expiring > 0 && coins.nextExpiryAt && (
                    <small>
                      {coinText(coins.expiring)} vencem a partir de{" "}
                      {formatDate(coins.nextExpiryAt)}
                    </small>
                  )}
                </span>
                <strong>{coinText(coins.balance)}</strong>
              </li>
            );
          })}
        </ol>
      )}
    </Block>
  );
}

export function CoinsDesk({
  desk,
  customers,
}: {
  desk: Desk;
  customers: DeskCustomers;
}) {
  const { query, views, complete } = customers;
  const total = (key: "balance" | "expiring" | "earned" | "spent") =>
    views.reduce((sum, view) => sum + (view.customer.coins?.[key] ?? 0), 0);
  const names = new Map(views.map((view) => [view.customer.id, view.label]));
  const delivered = desk.list.filter(
    (order) => laneOf(order) === "done",
  ).length;
  if (query.isError)
    return <LoadError what="Os Coins" retry={() => void query.refetch()} />;
  if (query.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando Coins"
      />
    );
  return (
    <>
      {complete ? (
        <Figures
          items={[
            {
              label: "Com os clientes agora",
              value: coinText(total("balance")),
              note: "Cada Coin vale R$ 1 de desconto",
            },
            {
              label: "Vencem em 30 dias",
              value: coinText(total("expiring")),
              note: `de ${count(views.filter((view) => (view.customer.coins?.expiring ?? 0) > 0).length, "cliente", "clientes")}`,
              to: `${adminPath("clientes")}?coins=expiring`,
            },
            { label: "Já creditados", value: coinText(total("earned")) },
            { label: "Já usados", value: coinText(total("spent")) },
          ]}
        />
      ) : (
        <p className="ad-locked">
          Os totais e o saldo de cada cliente em lista dependem da atualização
          do banco. Enquanto isso, o saldo aparece na ficha do cliente.
        </p>
      )}
      <div className="ad-split">
        <div>
          {complete && <Holders customers={customers} />}
          <Block title="Extrato">
            <CoinLedger
              nameOf={(entry) =>
                names.get(entry.userId) ?? entry.userEmail ?? "Conta removida"
              }
              done={desk.refresh}
            />
          </Block>
        </div>
        <aside>
          <section>
            <h2>Creditar Coins</h2>
            <Credit desk={desk} customers={customers} />
          </section>
          <section className="hr-panel">
            <h2>Cashback de pedidos</h2>
            <p>
              O valor sai pronto dentro de cada pedido entregue, conforme o rank
              do cliente, e nunca é creditado duas vezes.
            </p>
            <div className="hr-actions">
              {delivered > 0 && (
                <Link
                  className="hr-link"
                  to={`${adminPath("pedidos")}?fase=done`}
                >
                  Ver entregues
                </Link>
              )}
              <Link className="hr-link" to={adminPath("regras")}>
                Mudar percentuais
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
