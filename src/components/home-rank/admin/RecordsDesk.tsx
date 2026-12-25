import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { homeRankAdminCustomerPath } from "@/config/routes";
import type { Desk } from "@/hooks/useDesk";
import type { DeskCustomers } from "@/hooks/useDeskCustomers";
import {
  answerCollectionRequest,
  collectorErrorText,
  reviewPieceClaim,
  type AdminInbox,
  type ClaimDecision,
  type ContactChannel,
} from "@/services/collector/collector-service";
import { useDeskCollections } from "@/hooks/useDeskCollections";
import { formatMoney, pieceLabel } from "../ranks";
import { Block, LoadError } from "../account/parts";
import { Empty, Fail } from "./parts";
import { StartCollection } from "./StartCollection";

const CHANNEL_LABELS: Record<ContactChannel, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  email: "e-mail",
  other: "outro canal",
};

type Draft = Pick<ClaimDecision, "decision"> & { price: string; date: string };

function ClaimReview({
  claim,
  customerId,
  onDone,
}: {
  customerId: string | undefined;
  claim: AdminInbox["claims"][number];
  onDone: () => Promise<unknown>;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      claim.items.map((item) => [
        item.id,
        {
          decision: "confirmed",
          price: "",
          date: item.approxYear ? `${item.approxYear}-01-01` : "",
        },
      ]),
    ),
  );
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (id: string, patch: Partial<Draft>) =>
    setDrafts((current) => ({
      ...current,
      [id]: { ...current[id], ...patch },
    }));
  const confirmed = claim.items.filter(
    (item) => drafts[item.id].decision === "confirmed",
  ).length;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await reviewPieceClaim({
        claimId: claim.id,
        reply: reply.trim(),
        decisions: claim.items.map((item) => {
          const draft = drafts[item.id];
          return {
            itemId: item.id,
            decision: draft.decision,
            priceBrl: draft.price ? Number(draft.price) : null,
            receivedOn: draft.date || null,
          };
        }),
      });
      await onDone();
    } catch (reason) {
      setError(collectorErrorText(reason));
      setBusy(false);
    }
  };

  return (
    <form className="hr-panel hr-review" onSubmit={submit}>
      <h3>{claim.customerName ?? claim.customerEmail}</h3>
      {customerId && (
        <Link
          className="hr-link ad-start"
          to={homeRankAdminCustomerPath(customerId)}
        >
          Ver a ficha do cliente
        </Link>
      )}
      <p>
        Comprava por {CHANNEL_LABELS[claim.contactChannel]}:{" "}
        <b>{claim.contactValue}</b>
        {claim.note ? `. “${claim.note}”` : ""}
      </p>
      <ul>
        {claim.items.map((item) => {
          const draft = drafts[item.id];
          return (
            <li key={item.id}>
              <label className="hr-check">
                <input
                  type="checkbox"
                  checked={draft.decision === "confirmed"}
                  onChange={(event) =>
                    change(item.id, {
                      decision: event.target.checked ? "confirmed" : "rejected",
                    })
                  }
                />
                <span>
                  <b>{item.title}</b>
                  {item.approxYear
                    ? `Por volta de ${item.approxYear}`
                    : "Ano não informado"}
                </span>
              </label>
              <label>
                Valor (R$)
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="Não sei"
                  disabled={draft.decision !== "confirmed"}
                  value={draft.price}
                  onChange={(event) =>
                    change(item.id, { price: event.target.value })
                  }
                />
              </label>
              <label>
                Recebida em
                <input
                  type="date"
                  disabled={draft.decision !== "confirmed"}
                  value={draft.date}
                  onChange={(event) =>
                    change(item.id, { date: event.target.value })
                  }
                />
              </label>
            </li>
          );
        })}
      </ul>
      <label>
        Resposta para o cliente (opcional)
        <input
          maxLength={500}
          value={reply}
          onChange={(event) => setReply(event.target.value)}
        />
      </label>
      {error && (
        <p className="hr-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="hr-button" disabled={busy}>
        {busy
          ? "Salvando…"
          : confirmed
            ? `Confirmar ${pieceLabel(confirmed)}`
            : "Recusar registro"}
      </button>
    </form>
  );
}

/** O que chega de fora dos pedidos: peças antigas e coleções. */
export function RecordsDesk({
  desk,
  customers,
}: {
  desk: Desk;
  customers: DeskCustomers;
}) {
  const { inbox, claims, requests, refresh } = desk;
  const idOf = (email: string) =>
    customers.views.find((view) => view.customer.email === email)?.customer.id;
  const [error, setError] = useState("");
  const collections = useDeskCollections();
  const done = () => Promise.all([refresh(), collections.refresh()]);
  if (inbox.isError)
    return (
      <LoadError
        what="A lista de registros"
        retry={() => void inbox.refetch()}
      />
    );
  if (inbox.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando registros"
      />
    );
  return (
    <>
      <Block title="Peças compradas antes do site">
        {claims.length === 0 ? (
          <Empty>Nenhum registro esperando resposta.</Empty>
        ) : (
          <div className="ad-stack">
            {claims.map((claim) => (
              <ClaimReview
                key={claim.id}
                claim={claim}
                customerId={idOf(claim.customerEmail)}
                onDone={refresh}
              />
            ))}
          </div>
        )}
      </Block>
      <Block title="Pedidos de coleção">
        <Fail text={error} />
        {requests.length === 0 ? (
          <Empty>Nenhum pedido novo.</Empty>
        ) : (
          <ul className="hr-list">
            {requests.map((request) => {
              const collection = collections.list.find(
                (item) => item.id === request.collectionId,
              );
              return (
                <li key={request.id}>
                  <div>
                    <strong>
                      {request.customerName ?? request.customerEmail}:{" "}
                      {request.collectionName}, {pieceLabel(request.pieces)}
                    </strong>
                    <span>
                      {request.paymentMode === "monthly"
                        ? `Mensal, ${request.pieces}x de ${formatMoney(request.shownTotal / request.pieces)}`
                        : `De uma vez, ${formatMoney(request.shownTotal)}`}
                    </span>
                    <span>{request.customerEmail}</span>
                  </div>
                  <button
                    type="button"
                    className={collection ? "hr-link" : "hr-button"}
                    onClick={() =>
                      void answerCollectionRequest(request.id)
                        .then(refresh)
                        .catch((reason: unknown) =>
                          setError(collectorErrorText(reason)),
                        )
                    }
                  >
                    {collection ? "Dispensar" : "Marcar como respondido"}
                  </button>
                  {collection && (
                    <StartCollection
                      request={request}
                      collection={collection}
                      onDone={done}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Block>
    </>
  );
}
