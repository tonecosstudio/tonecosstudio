import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Mail, MessageCircle } from "lucide-react";
import { homeRankAdminCollectionPath } from "@/config/routes";
import {
  useCovers,
  useCustomerRank,
  useDeskAction,
  type Desk,
} from "@/hooks/useDesk";
import type { DeskCustomers } from "@/hooks/useDeskCustomers";
import { useDeskCollections } from "@/hooks/useDeskCollections";
import type { DeskDelivery } from "@/services/admin/desk/collections-desk-service";
import {
  CUSTOMER_STATUS,
  type CustomerView,
} from "@/services/admin/desk/customers";
import {
  loadCustomerFile,
  saveCustomerNote,
  type CustomerFile,
} from "@/services/admin/desk/customers-service";
import { loadCustomerPieces } from "@/services/admin/desk/desk-service";
import { groupBy } from "@/services/admin/desk/group-by";
import { whatsappLink } from "@/services/admin/desk/order-lanes";
import { formatMoney, formatPoints, pieceLabel, rankInfo } from "../ranks";
import { Block, formatDate, LoadError, Picture } from "../account/parts";
import { CoinLedger } from "./CoinLedger";
import { CreditCoins } from "./CreditCoins";
import {
  age,
  coinText,
  count,
  Empty,
  Fail,
  Figures,
  OrderTicket,
  StatusTag,
} from "./parts";
import { adminPath } from "./sections";

const CHANNEL = {
  email: "e-mail",
  whatsapp: "WhatsApp",
  phone: "telefone",
} as const;
const ORIGIN = {
  before_site: "Antes do site",
  order: "Pedido",
  collection: "Coleção",
} as const;

function Note({ view, desk }: { view: CustomerView; desk: Desk }) {
  const saved = view.customer.note ?? "";
  const [text, setText] = useState(saved);
  const { busy, error, run } = useDeskAction();
  return (
    <form
      className="hr-panel ad-note"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await saveCustomerNote(view.customer.id, text.trim());
          await desk.refresh();
        });
      }}
    >
      <label>
        Anotação da equipe
        <textarea
          rows={3}
          maxLength={2000}
          placeholder="Gostos, combinados, o que lembrar"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <p className="hr-note">O cliente não vê.</p>
      <Fail text={error} />
      {text.trim() !== saved && (
        <button type="submit" className="hr-button ad-start" disabled={busy}>
          {busy ? "Salvando…" : "Salvar anotação"}
        </button>
      )}
    </form>
  );
}

function Contact({ view, file }: { view: CustomerView; file: CustomerFile }) {
  const { address } = file;
  return (
    <section className="hr-panel ad-contact">
      <h2>Contato e entrega</h2>
      <dl>
        <div>
          <dt>E-mail</dt>
          <dd>{view.customer.email}</dd>
        </div>
        <div>
          <dt>Telefone</dt>
          <dd>{file.phone ?? "Não informou"}</dd>
        </div>
        {file.channel && (
          <div>
            <dt>Prefere</dt>
            <dd>{CHANNEL[file.channel]}</dd>
          </div>
        )}
        <div>
          <dt>Entrega</dt>
          <dd>
            {address ? (
              <address>
                {address.street}, {address.number}
                {address.complement ? `, ${address.complement}` : ""}
                <br />
                {address.neighborhood}, {address.city}, {address.state}
                <br />
                CEP {address.zipCode.replace(/^(\d{5})(\d{3})$/, "$1-$2")}
              </address>
            ) : (
              "Ainda sem endereço"
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function Plans({ deliveries }: { deliveries: DeskDelivery[] }) {
  const collections = useDeskCollections().list;
  const plans = groupBy(deliveries, (item) => item.subscriptionId);
  if (plans.size === 0) return null;
  return (
    <Block title="Coleções">
      <ul className="hr-list">
        {[...plans.values()].map((items) => {
          const collection = collections.find(
            (entry) => entry.id === items[0].collectionId,
          );
          const paid = items.filter((item) => item.paid).length;
          return (
            <li key={items[0].subscriptionId} data-rank={collection?.accent}>
              <div>
                <Link
                  className="hr-link"
                  to={homeRankAdminCollectionPath(items[0].collectionId)}
                >
                  {collection?.name ?? "Coleção"}
                </Link>
                <span>
                  {items[0].mode === "monthly"
                    ? `${paid} de ${items.length} meses pagos`
                    : paid > 0
                      ? "Paga de uma vez"
                      : "Pagamento único em aberto"}
                  , {formatMoney(items[0].total)}
                </span>
              </div>
              <b>
                {items.filter((item) => item.status === "delivered").length} de{" "}
                {items.length} entregues
              </b>
            </li>
          );
        })}
      </ul>
    </Block>
  );
}

function Shelf({ userId }: { userId: string }) {
  const pieces = useQuery({
    queryKey: ["desk-pieces", userId],
    queryFn: () => loadCustomerPieces(userId),
    retry: false,
  });
  const list = [...(pieces.data ?? [])].sort((a, b) =>
    (b.receivedOn ?? "").localeCompare(a.receivedOn ?? ""),
  );
  const cover = useCovers(
    list.map((piece) => piece.modelSlug ?? "").filter(Boolean),
  );
  return (
    <Block title="Estante">
      {pieces.isError ? (
        <LoadError what="A estante" retry={() => void pieces.refetch()} />
      ) : pieces.isPending ? (
        <div
          className="ac-skeleton"
          role="status"
          aria-label="Carregando estante"
        />
      ) : list.length === 0 ? (
        <Empty>Nenhuma peça na estante ainda.</Empty>
      ) : (
        <ul className="ad-shelf">
          {list.map((piece) => (
            <li key={piece.id}>
              <Picture
                src={piece.exampleImage ?? cover(piece.modelSlug ?? undefined)}
                name={piece.title}
              />
              <strong>{piece.title}</strong>
              <span>
                {ORIGIN[piece.origin]}
                {piece.receivedOn && `, ${piece.receivedOn.slice(0, 4)}`}
              </span>
              <span>
                {piece.priceBrl === null
                  ? "Sem valor"
                  : formatMoney(piece.priceBrl)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function File({
  view,
  desk,
  complete,
}: {
  view: CustomerView;
  desk: Desk;
  complete: boolean;
}) {
  const { customer, orders } = view;
  const plans = new Set(view.deliveries.map((item) => item.subscriptionId))
    .size;
  const file = useQuery({
    queryKey: ["desk-customer", customer.id],
    queryFn: () => loadCustomerFile(customer.id),
    retry: false,
  });
  const rank = useCustomerRank(customer.id);
  const cover = useCovers(orders.map((order) => order.items[0]?.slug ?? ""));
  const phone = file.data?.phone ?? customer.phone;
  // A lista traz também o que está para vencer; a leitura da ficha é a mais nova.
  const coins = file.data
    ? { ...file.data.coins, expiring: customer.coins?.expiring ?? 0 }
    : customer.coins;
  const shown = [...orders].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  return (
    <>
      <header className="ad-hero" data-rank={rank.known ? rank.rank : "E"}>
        <b
          role="img"
          aria-label={
            rank.known ? `Rank ${rank.rank}` : "Rank ainda não calculado"
          }
        >
          {rank.known ? rank.rank : "?"}
        </b>
        <div>
          <StatusTag status={view.status} />
          <h1>{view.label}</h1>
          <p>
            {rank.known
              ? `${rankInfo(rank.rank).level} com ${formatPoints(rank.points)}. `
              : ""}
            {CUSTOMER_STATUS[view.status].hint}. Cliente desde{" "}
            {formatDate(customer.createdAt)}
            {customer.lastSeenAt
              ? `, entrou no site ${age(customer.lastSeenAt)}`
              : ""}
            .
          </p>
          <div className="hr-actions">
            {phone && (
              <a
                className="hr-button"
                href={whatsappLink(
                  phone,
                  `Oi${customer.name ? `, ${customer.name.split(" ")[0]}` : ""}! Aqui é da TONART Studio.`,
                )}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={20} aria-hidden="true" />
                Chamar no WhatsApp
              </a>
            )}
            <a
              className={phone ? "hr-link ad-icon-link" : "hr-button"}
              href={`mailto:${customer.email}`}
            >
              <Mail size={20} aria-hidden="true" />
              Escrever e-mail
            </a>
          </div>
        </div>
      </header>
      <Figures
        items={[
          {
            label: "Já pagou",
            value: formatMoney(view.paid),
            note: `${count(orders.length, "pedido", "pedidos")}${plans > 0 ? ` e ${count(plans, "assinatura", "assinaturas")}` : ""}`,
          },
          {
            label: "Falta pagar",
            value: formatMoney(view.owed),
            note:
              view.open > 0
                ? count(view.open, "pedido aberto", "pedidos abertos")
                : view.owed > 0
                  ? "Parcelas de coleção"
                  : "Nada aberto",
          },
          {
            label: "Estante",
            value: rank.known ? pieceLabel(rank.pieces) : "…",
            note:
              rank.cashback === null
                ? undefined
                : `Cashback de ${rank.cashback}%`,
          },
          {
            label: "Coins",
            value: coins ? coinText(coins.balance) : "…",
            note: coins
              ? coins.expiring > 0
                ? `${coinText(coins.expiring)} vencem em 30 dias`
                : `${coinText(coins.spent)} já usados`
              : undefined,
          },
        ]}
      />
      <div className="ad-split">
        <div>
          <Block title="Pedidos">
            {shown.length === 0 ? (
              <Empty>Ainda não pediu nada.</Empty>
            ) : (
              <div className="ad-tickets">
                {shown.map((order) => (
                  <OrderTicket
                    key={order.id}
                    order={order}
                    cover={cover(order.items[0]?.slug)}
                  />
                ))}
              </div>
            )}
          </Block>
          <Plans deliveries={view.deliveries} />
          <Shelf userId={customer.id} />
          <Block title="Extrato de Coins">
            <CoinLedger userId={customer.id} done={desk.refresh} />
          </Block>
        </div>
        <aside>
          {complete && (
            <Note key={customer.note ?? ""} view={view} desk={desk} />
          )}
          {file.isError ? (
            <LoadError what="O contato" retry={() => void file.refetch()} />
          ) : file.isPending ? (
            <div
              className="ac-skeleton"
              role="status"
              aria-label="Carregando contato"
            />
          ) : (
            <Contact view={view} file={file.data} />
          )}
          <section>
            <h2>Creditar Coins</h2>
            <CreditCoins customer={customer} done={desk.refresh} />
          </section>
        </aside>
      </div>
    </>
  );
}

/** Ficha de um cliente: tudo que a equipe precisa saber antes de falar com ele. */
export function CustomerDesk({
  id,
  desk,
  customers,
}: {
  id: string;
  desk: Desk;
  customers: DeskCustomers;
}) {
  const { query, views, complete } = customers;
  const view = views.find((item) => item.customer.id === id);
  const back = (
    <Link className="hr-link hr-back" to={adminPath("clientes")}>
      Voltar aos clientes
    </Link>
  );
  if (query.isError)
    return <LoadError what="O cliente" retry={() => void query.refetch()} />;
  if (query.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando cliente"
      />
    );
  return (
    <div className="ad-person-page">
      {back}
      {view ? (
        <File view={view} desk={desk} complete={complete} />
      ) : (
        <Empty>Esse cliente não foi encontrado.</Empty>
      )}
    </div>
  );
}
