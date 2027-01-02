import { PUBLIC_ROUTES } from "@/config/routes";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Minus } from "lucide-react";
import type { AccountData } from "@/hooks/useAccountData";
import {
  cashbackForRank,
  coinsOnSingleOrders,
  pointsForPiece,
  RANK_ORDER,
} from "@/services/collector/rank-points";
import {
  formatMoney,
  formatPoints,
  pieceLabel,
  RANKS,
  rankProgress,
  GIFT,
} from "../ranks";
import { Cabinet } from "./Cabinet";
import { Evolution } from "./Evolution";
import { orderView, sortOrders } from "./order-status";
import { Block, formatDate, LoadError, OrderCard } from "./parts";
import { RankRoad } from "./RankRoad";
import { REPLAY } from "./RankUp";

export function OrdersPanel({ data }: { data: AccountData }) {
  const { account } = data;
  const [filter, setFilter] = useState<"open" | "done">("open");
  if (account.isError)
    return (
      <LoadError what="Seus pedidos" retry={() => void account.refetch()} />
    );
  if (!account.data)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando pedidos"
      />
    );
  const open = account.data.orders.filter((order) => !orderView(order).done);
  const done = account.data.orders.filter((order) => orderView(order).done);
  const rows = sortOrders(filter === "open" ? open : done);
  return (
    <>
      <div className="ac-bar">
        <div className="hr-chips" role="group" aria-label="Filtrar pedidos">
          <button
            type="button"
            aria-pressed={filter === "open"}
            onClick={() => setFilter("open")}
          >
            Em andamento ({open.length})
          </button>
          <button
            type="button"
            aria-pressed={filter === "done"}
            onClick={() => setFilter("done")}
          >
            Concluídos ({done.length})
          </button>
        </div>
        <Link className="hr-button" to={PUBLIC_ROUTES.homeRankQuote}>
          Novo pedido
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="hr-note">
          {filter === "open"
            ? "Nenhum pedido em andamento."
            : "Nenhum pedido concluído pelo site ainda."}
        </p>
      ) : (
        <div className="ac-orders">
          {rows.map((order) => (
            <OrderCard key={order.id} order={order} data={data} heading="h2" />
          ))}
        </div>
      )}
    </>
  );
}

const SORTS = {
  recent: "Mais recentes",
  points: "Mais pontos",
  name: "Nome",
} as const;

export function ShelfPanel({ data }: { data: AccountData }) {
  const { shelf, card } = data;
  const [sort, setSort] = useState<keyof typeof SORTS>("recent");
  if (card.isError)
    return <LoadError what="Sua estante" retry={() => void card.refetch()} />;
  if (card.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando estante"
      />
    );
  const pieces = [...shelf].sort((a, b) =>
    sort === "name"
      ? a.title.localeCompare(b.title, "pt-BR")
      : sort === "points"
        ? b.points - a.points
        : (b.receivedOn ?? "").localeCompare(a.receivedOn ?? ""),
  );
  const known = shelf.flatMap((piece) => piece.priceBrl ?? []);
  const top = [...shelf].sort((a, b) => b.points - a.points)[0];
  const claims = card.data.claims;
  return (
    <>
      <dl className="ac-strip">
        <div>
          <dt>Peças</dt>
          <dd>{shelf.length}</dd>
        </div>
        <div>
          <dt>Valor das peças</dt>
          <dd>{formatMoney(known.reduce((sum, value) => sum + value, 0))}</dd>
        </div>
        <div>
          <dt>Vale mais pontos</dt>
          <dd>{top?.title ?? "Nenhum ainda"}</dd>
        </div>
      </dl>
      {shelf.length > 2 && (
        <div className="ac-bar">
          <div className="hr-chips" role="group" aria-label="Ordenar estante">
            {(Object.keys(SORTS) as Array<keyof typeof SORTS>).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={sort === key}
                onClick={() => setSort(key)}
              >
                {SORTS[key]}
              </button>
            ))}
          </div>
        </div>
      )}
      <Cabinet pieces={pieces} owner={data.session.name} />
      {claims.length > 0 && (
        <Block title="Registros enviados">
          <ul className="hr-list">
            {claims.map((claim) => (
              <li key={claim.id}>
                <div>
                  <strong>
                    {claim.items.map((item) => item.title).join(", ")}
                  </strong>
                  <span>Enviado em {formatDate(claim.createdAt)}</span>
                  {claim.reply && (
                    <span>Resposta da TONART Studio: {claim.reply}</span>
                  )}
                </div>
                <b>
                  {claim.status === "pending"
                    ? "Em análise"
                    : `${claim.items.filter((item) => item.decision === "confirmed").length} de ${pieceLabel(claim.items.length)}`}
                </b>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </>
  );
}

export function RankPanel({ data }: { data: AccountData }) {
  const { points, settings, coinsRules, shelf, rank } = data;
  const progress = rankProgress(points, settings.points);
  const examples = [150, 300, 500, 1000];
  const has = (letter: string, from: string) =>
    RANK_ORDER.indexOf(letter as never) >= RANK_ORDER.indexOf(from as never);
  const perks = [
    { label: "Voto nas próximas coleções", from: "C" },
    { label: "Desconto em extras", from: "A" },
  ];
  return (
    <>
      <section className="ac-rank">
        <div>
          <b>{rank}</b>
          <p>
            <strong>{formatPoints(points)}</strong>
            {progress.next
              ? `Faltam ${formatPoints(progress.missing)} para o rank ${progress.next}`
              : "Você está no topo"}
          </p>
        </div>
        <RankRoad points={points} rules={settings.points} />
        {rank !== "E" && (
          <button
            type="button"
            className="hr-button"
            onClick={() => window.dispatchEvent(new Event(REPLAY))}
          >
            Rever minha subida
          </button>
        )}
      </section>
      {progress.next && (
        <Block title={`Como chegar ao rank ${progress.next}`}>
          <p className="hr-note ac-ways-note">
            Cada peça recebida vale pontos. Qualquer uma destas opções basta.
          </p>
          <ul className="ac-ways">
            {examples.map((price) => {
              const count = Math.ceil(
                progress.missing / pointsForPiece(price, settings.points),
              );
              return (
                <li key={price}>
                  <strong>{pieceLabel(count)}</strong>
                  <span>de {formatMoney(price)}</span>
                </li>
              );
            })}
          </ul>
        </Block>
      )}
      <Block title="O que cada rank libera">
        <div className="ac-scroll">
          <table className="ac-perks">
            <thead>
              <tr>
                <th scope="col">Vantagem</th>
                {RANKS.map((item) => (
                  <th
                    key={item.letter}
                    scope="col"
                    data-now={item.letter === rank}
                  >
                    {item.letter}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Pontos</th>
                {RANKS.map((item) => (
                  <td key={item.letter} data-now={item.letter === rank}>
                    {settings.points.minimum[item.letter].toLocaleString(
                      "pt-BR",
                    )}
                  </td>
                ))}
              </tr>
              {coinsRules && coinsOnSingleOrders(coinsRules) && (
                <tr>
                  <th scope="row">Cashback em Coins</th>
                  {RANKS.map((item) => (
                    <td key={item.letter} data-now={item.letter === rank}>
                      {cashbackForRank(item.letter, coinsRules)}%
                    </td>
                  ))}
                </tr>
              )}
              {perks.map((perk) => (
                <tr key={perk.label}>
                  <th scope="row">{perk.label}</th>
                  {RANKS.map((item) => (
                    <td key={item.letter} data-now={item.letter === rank}>
                      {has(item.letter, perk.from) ? (
                        <Check size={20} strokeWidth={3} aria-label="Sim" />
                      ) : (
                        <Minus size={18} aria-label="Não" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hr-gift">
          <strong>{GIFT.title}</strong>
          {GIFT.text}
        </p>
      </Block>
      {shelf.filter((piece) => piece.receivedOn).length > 1 && (
        <Block title="Sua evolução">
          <Evolution pieces={shelf} rules={settings.points} />
        </Block>
      )}
    </>
  );
}
