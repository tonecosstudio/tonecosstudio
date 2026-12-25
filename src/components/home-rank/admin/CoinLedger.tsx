import { useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { homeRankAdminCustomerPath } from "@/config/routes";
import { useDeskAction } from "@/hooks/useDesk";
import {
  LEDGER_PAGE,
  loadCoinLedger,
  type CoinEntry,
} from "@/services/admin/desk/customers-service";
import { reverseCoins } from "@/services/admin/desk/desk-service";
import { formatDate, LoadError } from "../account/parts";
import { coinText, Empty, Fail } from "./parts";

const TYPE: Record<CoinEntry["type"], string> = {
  admin_credit: "Crédito",
  purchase_spend: "Uso em pedido",
  refund: "Devolução",
  shipment_bonus: "Bônus de coleção",
  purchase_reversal: "Uso estornado",
  bonus_reversal: "Bônus estornado",
  legacy_import: "Saldo antigo",
};
/** Só estes dois tipos têm estorno no banco. */
const REVERSIBLE = new Set<CoinEntry["type"]>([
  "purchase_spend",
  "shipment_bonus",
]);

function Entry({
  entry,
  nameOf,
  done,
}: {
  entry: CoinEntry;
  nameOf?: (entry: CoinEntry) => string;
  done: () => Promise<unknown>;
}) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const { busy, error, run } = useDeskAction("coins");
  return (
    <li>
      <span>
        <b>{entry.reason}</b>
        {nameOf && (
          <>
            <Link
              className="hr-link"
              to={homeRankAdminCustomerPath(entry.userId)}
            >
              {nameOf(entry)}
            </Link>{" "}
          </>
        )}
        {TYPE[entry.type]} em {formatDate(entry.createdAt)}
        {entry.expiresAt &&
          entry.delta > 0 &&
          `, vale até ${formatDate(entry.expiresAt)}`}
      </span>
      <span className="ad-entry-end">
        {REVERSIBLE.has(entry.type) && !entry.reversed && !asking && (
          <button
            type="button"
            className="hr-link"
            onClick={() => setAsking(true)}
          >
            Estornar
          </button>
        )}
        <strong data-out={entry.delta < 0}>
          {entry.delta > 0 ? "+" : "−"}
          {coinText(Math.abs(entry.delta))}
        </strong>
      </span>
      {asking && (
        <form
          className="hr-panel"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await reverseCoins(entry, reason.trim());
              setAsking(false);
              await done();
            });
          }}
        >
          <label>
            Motivo do estorno
            <input
              required
              minLength={4}
              maxLength={200}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <Fail text={error} />
          <div className="hr-actions">
            <button
              type="submit"
              className="hr-button"
              disabled={busy || reason.trim().length < 4}
            >
              {busy ? "Estornando…" : "Estornar"}
            </button>
            <button
              type="button"
              className="hr-link"
              onClick={() => setAsking(false)}
            >
              Voltar
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

/** Extrato de Coins: da loja inteira ou de um cliente. */
export function CoinLedger({
  userId = null,
  nameOf,
  done,
}: {
  userId?: string | null;
  nameOf?: (entry: CoinEntry) => string;
  done: () => Promise<unknown>;
}) {
  const [limit, setLimit] = useState(userId ? 10 : LEDGER_PAGE);
  const ledger = useQuery({
    queryKey: ["desk-coins", userId, limit],
    queryFn: () => loadCoinLedger(userId, limit),
    placeholderData: keepPreviousData,
    retry: false,
  });
  if (ledger.isError)
    return <LoadError what="O extrato" retry={() => void ledger.refetch()} />;
  if (ledger.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando extrato"
      />
    );
  const { rows, total, complete } = ledger.data;
  return (
    <>
      {rows.length === 0 ? (
        <Empty>Nenhum lançamento ainda.</Empty>
      ) : (
        <ul className="ac-entries ad-entries">
          {rows.map((entry) => (
            <Entry key={entry.id} entry={entry} nameOf={nameOf} done={done} />
          ))}
        </ul>
      )}
      {!complete && (
        <p className="hr-note">
          Aqui aparecem só os lançamentos mais novos da loja. O extrato inteiro
          depende da atualização do banco.
        </p>
      )}
      {rows.length < total && (
        <button
          type="button"
          className="hr-button ad-start"
          disabled={ledger.isFetching}
          onClick={() => setLimit(limit + LEDGER_PAGE)}
        >
          Mostrar mais
        </button>
      )}
    </>
  );
}
