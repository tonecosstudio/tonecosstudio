import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useDeskAction } from "@/hooks/useDesk";
import {
  DELIVERY_STEPS,
  loadCollectionDeliveries,
  updateDeliveries,
  type DeliveryStatus,
  type DeskCollection,
  type DeskDelivery,
} from "@/services/admin/desk/collections-desk-service";
import { toMake } from "@/services/admin/desk/collection-money";
import { whatsappLink } from "@/services/admin/desk/order-lanes";
import {
  addMonths,
  monthLong,
  monthOf,
  monthShort,
  type Month,
} from "@/services/collections/collection-calendar";
import {
  cancelCollectionPlan,
  onlinePaymentErrorText,
} from "@/services/payments/online-payment-service";
import { LoadError, Picture } from "../account/parts";
import { formatMoney } from "../ranks";
import { count, Empty, Fail } from "./parts";

const SPAN = 8;

function Person({
  delivery,
  busy,
  title,
  onChange,
  onCancel,
}: {
  delivery: DeskDelivery;
  busy: boolean;
  title: string;
  onChange: (change: Parameters<typeof updateDeliveries>[1]) => void;
  onCancel: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState(delivery.trackingCode ?? "");
  const name = delivery.customerName || delivery.customerEmail;
  const paid =
    delivery.mode === "full"
      ? delivery.total
      : delivery.total / delivery.pieces;
  return (
    <li>
      <p>
        <strong>{name}</strong>
        <span>
          Peça {delivery.number} de {delivery.pieces}
          {delivery.charge === "active" && ", cobrança automática"}
        </span>
        {delivery.charge === "late" && <b>Parcela não entrou</b>}
      </p>
      <label className="hr-check">
        <input
          type="checkbox"
          checked={delivery.paid}
          disabled={busy}
          onChange={(event) => onChange({ paid: event.target.checked })}
        />
        <span>
          {delivery.mode === "full" ? "Pagou tudo" : "Pagou o mês"},{" "}
          {formatMoney(paid)}
        </span>
      </label>
      <select
        aria-label={`Etapa de ${name}`}
        disabled={busy}
        value={delivery.status}
        onChange={(event) =>
          onChange({ status: event.target.value as DeliveryStatus })
        }
      >
        {DELIVERY_STEPS.map((step) => (
          <option
            key={step.id}
            value={step.id}
            disabled={
              !delivery.paid &&
              (step.id === "shipped" || step.id === "delivered")
            }
          >
            {step.label}
          </option>
        ))}
      </select>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (code.trim()) onChange({ trackingCode: code.trim() });
        }}
      >
        <input
          aria-label={`Rastreio de ${name}`}
          placeholder="Rastreio"
          maxLength={32}
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
        {code.trim() !== (delivery.trackingCode ?? "") &&
          code.trim() !== "" && (
            <button type="submit" className="hr-button" disabled={busy}>
              Salvar
            </button>
          )}
      </form>
      {delivery.whatsapp && (
        <a
          className="hr-link"
          href={whatsappLink(
            delivery.whatsapp,
            `Oi, ${name.split(" ")[0]}! Aqui é da TONART Studio, sobre a sua peça ${title}.`,
          )}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </a>
      )}
      {!delivery.paid && delivery.status === "scheduled" && (
        <button
          type="button"
          className="hr-link"
          disabled={busy}
          onClick={() => (asking ? onCancel() : setAsking(true))}
        >
          {asking
            ? "Confirmar: parar a cobrança e tirar as peças não pagas"
            : "Cancelar assinatura"}
        </button>
      )}
    </li>
  );
}

function Batch({
  collection,
  itemId,
  deliveries,
  onDone,
}: {
  collection: DeskCollection;
  itemId: string;
  deliveries: DeskDelivery[];
  onDone: () => Promise<unknown>;
}) {
  const gateway = useCatalogGateway();
  const { busy, error, run } = useDeskAction();
  const item = collection.items.find((entry) => entry.id === itemId);
  const title = item?.label ?? item?.name ?? null;
  const paid = deliveries.filter((entry) => entry.paid).length;
  const waiting = deliveries.filter(toMake).length;
  const change = (
    ids: string[],
    patch: Parameters<typeof updateDeliveries>[1],
  ) =>
    void run(async () => {
      await updateDeliveries(ids, patch);
      await onDone();
    });
  // Cada botão move só quem está pronto para aquele passo.
  const moves = [
    {
      to: "in_production" as const,
      ids: deliveries
        .filter((entry) => entry.status === "scheduled")
        .map((entry) => entry.id),
    },
    {
      to: "shipped" as const,
      ids: deliveries
        .filter((entry) => entry.status === "in_production" && entry.paid)
        .map((entry) => entry.id),
    },
    {
      to: "delivered" as const,
      ids: deliveries
        .filter((entry) => entry.status === "shipped")
        .map((entry) => entry.id),
    },
  ].filter((move) => move.ids.length > 0);
  return (
    <section className="ad-batch" data-rank={collection.accent}>
      <header>
        <Picture
          src={gateway?.mediaUrl(item?.coverStorageKey ?? null) ?? null}
          name={title ?? "?"}
        />
        <div>
          <span>{collection.name}</span>
          <h3>{title ?? "Personagem a definir"}</h3>
          <p>
            {waiting === 0
              ? "Nada para fazer"
              : count(waiting, "peça para fazer", "peças para fazer")}
            , {paid} de {count(deliveries.length, "paga", "pagas")}
          </p>
          <div className="hr-actions">
            {moves.map((move) => (
              <button
                key={move.to}
                type="button"
                className="hr-button"
                disabled={busy || !title}
                onClick={() => change(move.ids, { status: move.to })}
              >
                {DELIVERY_STEPS.find((step) => step.id === move.to)!.action} (
                {move.ids.length})
              </button>
            ))}
          </div>
          {!title && (
            <p className="ad-locked">
              Defina o personagem na coleção para começar.
            </p>
          )}
        </div>
      </header>
      <Fail text={error} />
      <ul>
        {deliveries.map((delivery) => (
          <Person
            key={`${delivery.id}-${delivery.trackingCode}`}
            delivery={delivery}
            busy={busy}
            title={title ?? collection.name}
            onChange={(patch) => change([delivery.id], patch)}
            onCancel={() =>
              void run(async () => {
                try {
                  await cancelCollectionPlan(delivery.subscriptionId);
                } catch (reason) {
                  throw new Error(`Confira: ${onlinePaymentErrorText(reason)}`);
                }
                await onDone();
              })
            }
          />
        ))}
      </ul>
    </section>
  );
}

/** O que produzir, cobrar e enviar em cada mês, somando todas as coleções. */
export function MonthDesk({
  collections,
  refresh,
}: {
  collections: DeskCollection[];
  refresh: () => Promise<unknown>;
}) {
  const now = monthOf(new Date());
  const [from, setFrom] = useState(addMonths(now, -1));
  const [month, setMonth] = useState<Month>(now);
  const months = Array.from({ length: SPAN }, (_, index) =>
    addMonths(from, index),
  );
  const query = useQuery({
    queryKey: ["desk-deliveries", from],
    queryFn: () => loadCollectionDeliveries(from, addMonths(from, SPAN - 1)),
    retry: false,
  });
  if (query.isError)
    return <LoadError what="O mês" retry={() => void query.refetch()} />;
  const all = query.data ?? [];
  const totals = months.map(
    (entry) => all.filter((delivery) => delivery.month === entry).length,
  );
  const most = Math.max(1, ...totals);
  const current = all.filter((delivery) => delivery.month === month);
  const batches = [...new Set(current.map((delivery) => delivery.itemId))];
  const go = (step: number) => {
    setFrom(addMonths(from, step));
    setMonth(addMonths(month, step));
  };
  return (
    <div className="ad-board">
      <div className="ad-months" role="group" aria-label="Meses">
        <button
          type="button"
          aria-label="Meses anteriores"
          onClick={() => go(-SPAN)}
        >
          ‹
        </button>
        {months.map((entry, index) => (
          <button
            key={entry}
            type="button"
            aria-pressed={entry === month}
            onClick={() => setMonth(entry)}
          >
            <i style={{ height: `${(totals[index] / most) * 100}%` }} />
            <b>{totals[index]}</b>
            <span>{entry === now ? "Agora" : monthShort(entry)}</span>
          </button>
        ))}
        <button
          type="button"
          aria-label="Próximos meses"
          onClick={() => go(SPAN)}
        >
          ›
        </button>
      </div>
      <h2>
        {monthLong(month).replace(/^./, (letter) => letter.toUpperCase())}:{" "}
        {count(current.length, "peça", "peças")}
      </h2>
      {query.isPending ? (
        <div className="ac-skeleton" />
      ) : batches.length === 0 ? (
        <Empty>Nenhuma peça de coleção neste mês.</Empty>
      ) : (
        batches.map((itemId) => {
          const deliveries = current.filter(
            (delivery) => delivery.itemId === itemId,
          );
          const collection = collections.find(
            (item) => item.id === deliveries[0].collectionId,
          );
          return (
            collection && (
              <Batch
                key={itemId}
                collection={collection}
                itemId={itemId}
                deliveries={deliveries}
                onDone={refresh}
              />
            )
          );
        })
      )}
    </div>
  );
}
