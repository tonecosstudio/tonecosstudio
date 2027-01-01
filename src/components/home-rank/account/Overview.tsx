import { Link } from "react-router-dom";
import {
  ChevronRight,
  CircleAlert,
  Coins,
  Library,
  Trophy,
} from "lucide-react";
import { homeRankOrderPath, PUBLIC_ROUTES } from "@/config/routes";
import type { AccountData } from "@/hooks/useAccountData";
import { useMyCollections } from "@/hooks/useCollections";
import type { MyCollection } from "@/services/collections/collections-service";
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
import { MyCollectionCard } from "./CollectionsPanel";
import { orderView, sortOrders } from "./order-status";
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
function tasksFor(data: AccountData, collections: MyCollection[]): Task[] {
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
  for (const item of collections) {
    const { plan } = item;
    if (plan?.state !== "due" && plan?.state !== "late") continue;
    tasks.push({
      id: item.id,
      text:
        plan.state === "late"
          ? `A última parcela da coleção ${item.name} não passou`
          : `Falta pagar a coleção ${item.name}`,
      detail:
        plan.state === "late"
          ? "A próxima peça espera por ela"
          : plan.recurring
            ? `São ${plan.installments} parcelas, a primeira agora`
            : "O pagamento garante suas peças",
      action: plan.state === "late" ? "Resolver" : "Pagar",
      to: accountPath("colecoes"),
    });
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
  const active = sortOrders(orders.filter((order) => !orderView(order).done));
  const collections = (useMyCollections().data?.subscriptions ?? []).filter(
    (item) =>
      item.deliveries.some((delivery) => delivery.status !== "delivered"),
  );
  const tasks = tasksFor(data, collections);
  const latest = [...shelf]
    .sort((a, b) => (b.receivedOn ?? "").localeCompare(a.receivedOn ?? ""))
    .slice(0, 3);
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
      <header className="ac-hello">
        <div>
          <h1>{firstName ? `Oi, ${firstName}` : "Sua conta"}</h1>
          <p>
            {tasks.length > 0
              ? tasks.length === 1
                ? "Tem uma coisa esperando por você."
                : `Tem ${tasks.length} coisas esperando por você.`
              : active.length > 0 || collections.length > 0
                ? "Está tudo com a gente. Acompanhe por aqui."
                : "Peça sua próxima estatueta e acompanhe tudo por aqui."}
          </p>
        </div>
        <Link className="hr-button" to={PUBLIC_ROUTES.homeRankQuote}>
          Pedir uma peça
        </Link>
      </header>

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

      <ul className="ac-tiles" aria-label="Resumo da conta">
        {(
          [
            ["estante", Library, pieceLabel(shelf.length), "na estante"],
            ["rank", Trophy, `Rank ${progress.letter}`, formatPoints(points)],
            [
              "coins",
              Coins,
              `${(account.data?.coinsBalance ?? 0).toLocaleString("pt-BR")} Coins`,
              "para usar",
            ],
          ] as const
        ).map(([section, Icon, value, label]) => (
          <li key={section}>
            <Link to={accountPath(section)}>
              <Icon size={24} aria-hidden="true" />
              <span>
                <b>{value}</b>
                {label}
              </span>
            </Link>
          </li>
        ))}
      </ul>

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
          <p className="hr-note">
            Nenhum pedido em andamento. Escolha no{" "}
            <Link className="hr-link" to={PUBLIC_ROUTES.homeRankCatalog}>
              catálogo
            </Link>{" "}
            ou conte qual personagem você quer.
          </p>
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
              Todas as coleções
            </Link>
          }
        >
          {collections.slice(0, 2).map((item) => (
            <MyCollectionCard key={item.id} subscription={item} />
          ))}
        </Block>
      )}

      <section className="ac-hero">
        <div className="ac-hero-copy">
          <h2>Seu card de colecionador</h2>
          <p>
            {shelf.length === 0
              ? active.length > 0 || collections.length > 0
                ? "Quando a primeira peça chegar, ela soma pontos aqui."
                : "Cada peça que você recebe soma pontos e sobe seu rank."
              : `${pieceLabel(shelf.length)} na estante e ${formatPoints(points)}${data.memberSince ? `. Cliente desde ${data.memberSince}.` : "."}`}
          </p>
          <div className="hr-actions">
            <ShareCardButton
              rank={data.rank}
              name={data.session.name}
              pieces={shelf.length}
              points={points}
            />
            <Link className="hr-link" to={PUBLIC_ROUTES.homeRankPieces}>
              Já tenho peças da Tonecos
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
    </>
  );
}
