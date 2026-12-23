import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useDeskAction, type Desk } from "@/hooks/useDesk";
import { loadCoinLedger, loadCustomers, reverseCoins } from "@/services/admin/desk/desk-service";
import { laneOf } from "@/services/admin/desk/order-lanes";
import type { TonartAdminCoinEntry } from "@/services/admin/overview/tonart-admin-workspace-service";
import { Block, formatDate, LoadError } from "../account/parts";
import { CreditCoins } from "./CreditCoins";
import { Empty, Fail } from "./parts";
import { adminPath } from "./sections";

const TYPE: Record<TonartAdminCoinEntry["type"], string> = {
  admin_credit: "Crédito",
  purchase_spend: "Uso em pedido",
  refund: "Devolução",
  shipment_bonus: "Bônus de coleção",
  purchase_reversal: "Uso estornado",
  bonus_reversal: "Bônus estornado",
  legacy_import: "Saldo antigo",
};
/** Só estes dois tipos têm estorno no banco. */
const REVERSIBLE = new Set<TonartAdminCoinEntry["type"]>(["purchase_spend", "shipment_bonus"]);

function Credit({ desk }: { desk: Desk }) {
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const query = search.trim();
  const found = useQuery({
    queryKey: ["desk-customers", query, "coins"],
    queryFn: () => loadCustomers(query, 0),
    enabled: query.length >= 2,
    retry: false,
  });
  const customer = found.data?.rows.find((row) => row.id === chosen);
  return (
    <div className="ad-stack">
      <label className="ad-search">
        <span>Para quem?</span>
        <input
          type="search"
          placeholder="Nome ou e-mail do cliente"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setChosen(null);
          }}
        />
      </label>
      {found.isError && <LoadError what="A busca" retry={() => void found.refetch()} />}
      {query.length >= 2 && found.data?.rows.length === 0 && <Empty>Ninguém com esse nome ou e-mail.</Empty>}
      {!customer && found.data && found.data.rows.length > 0 && query.length >= 2 && (
        <ul className="ad-pick">
          {found.data.rows.slice(0, 6).map((row) => (
            <li key={row.id}>
              <button type="button" onClick={() => setChosen(row.id)}>
                <strong>{row.fullName || row.email}</strong>
                <span>{row.email}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {customer && (
        <>
          <p>
            <b>{customer.fullName || customer.email}</b>, {customer.email}
          </p>
          <CreditCoins key={customer.id} customer={customer} done={desk.refresh} />
        </>
      )}
    </div>
  );
}

function Entry({ entry, reversed, done }: { entry: TonartAdminCoinEntry; reversed: boolean; done: () => Promise<unknown> }) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const { busy, error, run } = useDeskAction("coins");
  return (
    <li>
      <span>
        <b>{entry.reason}</b>
        {TYPE[entry.type]}, {entry.userEmail ?? "conta removida"}, {formatDate(entry.createdAt)}
      </span>
      <span className="ad-entry-end">
        {REVERSIBLE.has(entry.type) && !reversed && !asking && (
          <button type="button" className="hr-link" onClick={() => setAsking(true)}>
            Estornar
          </button>
        )}
        <strong data-out={entry.delta < 0}>
          {entry.delta > 0 ? "+" : "−"}
          {Math.abs(entry.delta).toLocaleString("pt-BR")}
        </strong>
      </span>
      {asking && (
        <form
          className="hr-panel"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => { await reverseCoins(entry, reason.trim()); setAsking(false); await done(); });
          }}
        >
          <label>
            Motivo do estorno
            <input required minLength={4} maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <Fail text={error} />
          <div className="hr-actions">
            <button type="submit" className="hr-button" disabled={busy || reason.trim().length < 4}>
              {busy ? "Estornando…" : "Estornar"}
            </button>
            <button type="button" className="hr-link" onClick={() => setAsking(false)}>
              Voltar
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

export function CoinsDesk({ desk }: { desk: Desk }) {
  const ledger = useQuery({ queryKey: ["desk-coins"], queryFn: loadCoinLedger, retry: false });
  const entries = ledger.data ?? [];
  const reversed = new Set(entries.map((entry) => entry.reversesEntryId));
  const delivered = desk.list.filter((order) => laneOf(order) === "done").length;
  return (
    <div className="ac-pair">
      <Block title="Últimos lançamentos">
        {ledger.isError ? (
          <LoadError what="O extrato" retry={() => void ledger.refetch()} />
        ) : ledger.isPending ? (
          <div className="ac-skeleton" role="status" aria-label="Carregando extrato" />
        ) : entries.length === 0 ? (
          <Empty>Nenhum lançamento ainda.</Empty>
        ) : (
          <ul className="ac-entries ad-entries">
            {entries.map((entry) => (
              <Entry key={entry.id} entry={entry} reversed={reversed.has(entry.id)} done={desk.refresh} />
            ))}
          </ul>
        )}
      </Block>
      <div className="ad-stack ad-wide">
        <Block title="Creditar Coins">
          <Credit desk={desk} />
        </Block>
        <Block title="Cashback de pedidos">
          <p>
            O valor sai pronto dentro de cada pedido entregue, conforme o rank do cliente, e nunca é creditado duas vezes.{" "}
            {delivered > 0 && (
              <Link className="hr-link" to={`${adminPath("pedidos")}?fase=done`}>
                Ver pedidos entregues
              </Link>
            )}
          </p>
          <p className="hr-note">
            Os percentuais ficam em{" "}
            <Link className="hr-link" to={adminPath("regras")}>
              Regras
            </Link>
            .
          </p>
        </Block>
      </div>
    </div>
  );
}
