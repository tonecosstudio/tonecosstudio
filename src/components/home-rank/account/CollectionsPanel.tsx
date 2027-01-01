import { Link } from "react-router-dom";
import { Check, Lock } from "lucide-react";
import { homeRankCollectionPath } from "@/config/routes";
import type { AccountData } from "@/hooks/useAccountData";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCollections, useMyCollections } from "@/hooks/useCollections";
import {
  monthName,
  monthShort,
} from "@/services/collections/collection-calendar";
import type { MyCollection } from "@/services/collections/collections-service";
import { stateText } from "../CollectionJoin";
import { formatMoney, pieceLabel } from "../ranks";
import { CollectionPay } from "./CollectionPay";
import { PaymentReturn } from "./OnlinePay";
import { Block, formatDate, LoadError, Picture } from "./parts";

const STATUS: Record<string, string> = {
  scheduled: "Agendada",
  in_production: "Em produção",
  shipped: "A caminho",
  delivered: "Na estante",
};

/** Assinatura do cliente: próxima peça, parcelas e o mês de cada uma. */
export function MyCollectionCard({
  subscription,
  onChange,
}: {
  subscription: MyCollection;
  /** Sem ele, o cartão só informa: é assim que o painel usa. */
  onChange?: () => void;
}) {
  const gateway = useCatalogGateway();
  const { deliveries, mode, total } = subscription;
  const owned = deliveries.filter((item) => item.status === "delivered").length;
  const next = deliveries.find((item) => item.status !== "delivered");
  const paid = deliveries.filter((item) => item.paid).length;
  return (
    <section className="ac-album ac-saga" data-rank={subscription.accent}>
      <div>
        <h2>{subscription.name}</h2>
        <strong>
          {owned} de {pieceLabel(deliveries.length)}{" "}
          {deliveries.length === 1 ? "recebida" : "recebidas"}
        </strong>
        <p>
          {next
            ? `${next.status === "scheduled" ? "A próxima" : "Agora"}: ${next.item.hiddenNow ? "personagem em segredo" : (next.item.name ?? "personagem a revelar")}, ${next.status === "scheduled" ? `em ${monthName(next.month)}` : (STATUS[next.status] ?? "").toLowerCase()}.`
            : "Todas as peças do seu plano já chegaram."}
        </p>
        {next?.trackingCode && (
          <p>
            Rastreio: <b>{next.trackingCode}</b>
          </p>
        )}
        <p>
          {mode === "full"
            ? paid > 0
              ? `${formatMoney(total)} pagos de uma vez.`
              : `Falta confirmar o pagamento de ${formatMoney(total)}.`
            : `${paid} de ${deliveries.length} parcelas de ${formatMoney(total / deliveries.length)} pagas.`}
          {subscription.shipping ? " Frete incluído." : ""}
        </p>
        <Link
          className={onChange ? "hr-link" : "hr-button"}
          to={homeRankCollectionPath(subscription.slug)}
        >
          Ver o calendário
        </Link>
        {onChange && (
          <CollectionPay subscription={subscription} onChange={onChange} />
        )}
      </div>
      <ol aria-label="Suas peças">
        {deliveries.map((delivery) => (
          <li key={delivery.id} data-status={delivery.status}>
            {delivery.item.hiddenNow ? (
              <div className="ac-picture">
                <Lock size={30} aria-hidden="true" />
              </div>
            ) : (
              <Picture
                src={gateway?.mediaUrl(delivery.item.coverStorageKey) ?? null}
                name={delivery.item.name ?? "?"}
              />
            )}
            <b>{monthShort(delivery.month)}</b>
            <em>
              {delivery.item.hiddenNow
                ? "Surpresa"
                : (delivery.item.name ?? "A revelar")}
            </em>
            <span>
              {delivery.status === "delivered" && (
                <Check size={16} strokeWidth={3} aria-hidden="true" />
              )}
              {STATUS[delivery.status] ?? "Agendada"}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function CollectionsPanel({ data }: { data: AccountData }) {
  const mine = useMyCollections();
  const collections = useCollections();
  const requests = data.card.data?.requests ?? [];
  const waiting = requests.filter(
    (request) => request.status === "new" || mine.data === null,
  );
  const subscriptions = mine.data?.subscriptions ?? [];
  const others = (collections.data ?? []).filter(
    (item) =>
      item.state !== "closed" &&
      !subscriptions.some((entry) => entry.collectionId === item.id),
  );
  if (mine.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando coleções"
      />
    );
  return (
    <>
      <PaymentReturn onChange={() => void mine.refetch()} paid={false} />
      {mine.isError && (
        <LoadError what="Suas coleções" retry={() => void mine.refetch()} />
      )}
      {subscriptions.map((subscription) => (
        <MyCollectionCard
          key={subscription.id}
          subscription={subscription}
          onChange={() => void mine.refetch()}
        />
      ))}
      {waiting.length > 0 && (
        <Block title="Assinaturas pedidas">
          <ul className="hr-list">
            {waiting.map((request) => (
              <li key={request.id}>
                <div>
                  <strong>
                    {request.collectionName}, {pieceLabel(request.pieces)}
                  </strong>
                  <span>
                    {request.paymentMode === "monthly"
                      ? `${request.pieces}x de ${formatMoney(request.shownTotal / request.pieces)}`
                      : `${formatMoney(request.shownTotal)} de uma vez`}
                    , pedida em {formatDate(request.createdAt)}
                  </span>
                </div>
                <b>
                  {request.status === "new"
                    ? "Conferindo o frete"
                    : "Respondida"}
                </b>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {others.length > 0 && (
        <Block
          title={
            subscriptions.length > 0 ? "Outras coleções" : "Comece uma coleção"
          }
        >
          <ul className="hr-sagas">
            {others.map((item) => (
              <li key={item.id} data-rank={item.accent}>
                <Link to={homeRankCollectionPath(item.slug)}>
                  <strong>{item.name}</strong>
                  <span>
                    {pieceLabel(item.items.length)}. {stateText(item)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </>
  );
}
