import { Link } from "react-router-dom";
import { ChevronRight, CircleAlert } from "lucide-react";
import { homeRankOrderPath, PUBLIC_ROUTES } from "@/config/routes";
import type { AccountData } from "@/hooks/useAccountData";
import { useMyCollections } from "@/hooks/useCollections";
import { cashbackForRank } from "@/services/collector/rank-points";
import { CollectorCard } from "../CollectorCard";
import { ShareCardButton } from "../ShareCardButton";
import {
  formatMoney,
  formatPoints,
  pieceLabel,
  rankInfo,
  rankProgress,
} from "../ranks";
import { Cabinet } from "./Cabinet";
import { CoinEntries } from "./CoinsPanel";
import { MyCollectionCard } from "./CollectionsPanel";
import { Evolution } from "./Evolution";
import { orderView } from "./order-status";
import { Block, LoadError, OrderCard } from "./parts";
import { RankRoad } from "./RankRoad";
import { accountPath } from "./sections";

type Task = {
  id: string;
  text: string;
  detail: string;
  action: string;
  to: string;
};

/** Só o que depende do cliente: nada de aviso que ele não pode resolver. */
function tasksFor(data: AccountData): Task[] {
  const tasks: Task[] = [];
  for (const order of data.account.data?.orders ?? []) {
    if (orderView(order).waitingCustomer) {
      tasks.push({
        id: order.id,
        text: `O orçamento de ${order.modelSummary} está pronto`,
        detail: order.depositAmount
          ? `Reserve com ${formatMoney(order.depositAmount)} de entrada`
          : "Confira o valor e o prazo",
        action: "Ver orçamento",
        to: homeRankOrderPath(order.id),
      });
    }
  }
  if (data.profile.data && !data.profile.data.delivery_address) {
    tasks.push({
      id: "address",
      text: "Cadastre seu endereço de entrega",
      detail: "Sem ele não conseguimos calcular o frete",
      action: "Cadastrar",
      to: accountPath("dados"),
    });
  }
  return tasks;
}

export function Overview({ data }: { data: AccountData }) {
  const { points, settings, coinsRules, shelf, account } = data;
  const progress = rankProgress(points, settings.points);
  const next = progress.next ? rankInfo(progress.next) : null;
  const firstName = data.session.name.split(/\s+/)[0];
  const orders = account.data?.orders ?? [];
  const active = orders.filter((order) => !orderView(order).done);
  const collections = (useMyCollections().data?.subscriptions ?? []).filter(
    (item) =>
      item.deliveries.some((delivery) => delivery.status !== "delivered"),
  );
  const tasks = tasksFor(data);
  const latest = [...shelf]
    .sort((a, b) => (b.receivedOn ?? "").localeCompare(a.receivedOn ?? ""))
    .slice(0, 7);
  const gains =
    next &&
    [
      coinsRules &&
      cashbackForRank(next.letter, coinsRules) >
        cashbackForRank(progress.letter, coinsRules)
        ? `cashback de ${cashbackForRank(next.letter, coinsRules)}%`
        : null,
      next.perk && next.perk !== "Cashback máximo"
        ? next.perk.toLowerCase()
        : null,
    ].filter(Boolean);

  return (
    <>
      <section className="ac-hero">
        <div className="ac-hero-copy">
          <h1>{firstName ? `Oi, ${firstName}` : "Sua conta"}</h1>
          <p>
            {shelf.length === 0
              ? active.length > 0 || collections.length > 0
                ? "Seu card já existe. Quando a primeira peça chegar, ela soma pontos aqui."
                : "Seu card já existe. A primeira peça começa a sua história."
              : `${pieceLabel(shelf.length)} na estante e ${formatPoints(points)}${data.memberSince ? `. Cliente desde ${data.memberSince}.` : "."}`}
          </p>
          <div className="hr-actions">
            <Link className="hr-button" to={PUBLIC_ROUTES.homeRankQuote}>
              Pedir uma peça
            </Link>
            <ShareCardButton
              className="hr-link hr-share-link"
              rank={data.rank}
              name={data.session.name}
              pieces={shelf.length}
              points={points}
            />
            <Link className="hr-link" to={PUBLIC_ROUTES.homeRankPieces}>
              Registrar peças antigas
            </Link>
          </div>
        </div>
        <CollectorCard
          pieces={shelf.length}
          points={points}
          pointsRules={settings.points}
          coinsRules={coinsRules}
          name={data.session.name}
        />
        <div className="ac-hero-road">
          <RankRoad points={points} rules={settings.points} />
          <p>
            {next ? (
              <>
                <b>
                  Faltam {formatPoints(progress.missing)} para o rank{" "}
                  {next.letter}.
                </b>
                {gains &&
                  gains.length > 0 &&
                  ` Ele libera ${gains.join(" e ")}.`}
              </>
            ) : (
              <b>Você chegou ao rank máximo.</b>
            )}
          </p>
        </div>
      </section>

      {tasks.length > 0 && (
        <section className="ac-tasks" aria-label="Precisa de você">
          {tasks.map((task) => (
            <Link key={task.id} to={task.to}>
              <CircleAlert size={26} aria-hidden="true" />
              <span>
                <b>{task.text}</b>
                {task.detail}
              </span>
              <em>
                {task.action} <ChevronRight size={18} aria-hidden="true" />
              </em>
            </Link>
          ))}
        </section>
      )}

      <Block
        title="Pedidos em andamento"
        action={
          <Link className="hr-link" to={accountPath("pedidos")}>
            Todos os pedidos
          </Link>
        }
      >
        {account.isError ? (
          <LoadError what="Seus pedidos" retry={() => void account.refetch()} />
        ) : account.isPending ? (
          <div
            className="ac-skeleton"
            role="status"
            aria-label="Carregando pedidos"
          />
        ) : active.length === 0 ? (
          <p className="hr-note">Nenhum pedido em andamento.</p>
        ) : (
          <div className="ac-orders">
            {active.slice(0, 2).map((order) => (
              <OrderCard key={order.id} order={order} data={data} />
            ))}
          </div>
        )}
      </Block>

      {collections.length > 0 && (
        <Block
          title="Coleções em andamento"
          action={
            <Link className="hr-link" to={accountPath("colecoes")}>
              Ver coleções
            </Link>
          }
        >
          {collections.slice(0, 2).map((item) => (
            <MyCollectionCard key={item.id} subscription={item} />
          ))}
        </Block>
      )}

      <Block
        title="Minha estante"
        action={
          <Link className="hr-link" to={accountPath("estante")}>
            Ver a estante inteira
          </Link>
        }
      >
        {data.card.isError ? (
          <LoadError
            what="Sua estante"
            retry={() => void data.card.refetch()}
          />
        ) : (
          <Cabinet pieces={latest} owner={data.session.name} />
        )}
      </Block>

      <div className="ac-pair">
        <Block
          title="Sua evolução"
          action={
            <Link className="hr-link" to={accountPath("rank")}>
              Entender o rank
            </Link>
          }
        >
          <Evolution pieces={shelf} rules={settings.points} />
        </Block>
        <Block
          title={`${(account.data?.coinsBalance ?? 0).toLocaleString("pt-BR")} Coins para usar`}
          action={
            <Link className="hr-link" to={accountPath("coins")}>
              Ver extrato
            </Link>
          }
        >
          <CoinEntries
            entries={(account.data?.coinEntries ?? []).slice(0, 4)}
          />
        </Block>
      </div>
    </>
  );
}
