import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Copy, Instagram, Upload } from "lucide-react";
import { useDeskAction } from "@/hooks/useDesk";
import { usePastSales } from "@/hooks/usePastSales";
import {
  findPastSales,
  PAST_GROUP_ORDER,
  PAST_GROUPS,
  PAST_SORTS,
  PAST_STATUS,
  PAST_STATUS_ORDER,
  pastGroupOf,
  pastMessage,
  pastTotal,
  readPastSalesFile,
  type PastGroup,
  type PastOrder,
  type PastSort,
  type PastStatus,
  type PastView,
} from "@/services/admin/desk/past-sales";
import {
  importPastSales,
  savePastCustomer,
  savePastOrder,
} from "@/services/admin/desk/past-sales-service";
import { formatMoney } from "../ranks";
import { Block, formatDate, LoadError } from "../account/parts";
import { coinText, count, Empty, Fail, Figures } from "./parts";
import { adminPath } from "./sections";

const VISIBLE = 40;
type Refresh = () => Promise<unknown>;

const GroupTag = ({ group }: { group: PastGroup }) => (
  <b className="ad-status" data-status={PAST_GROUPS[group].tone}>
    {PAST_GROUPS[group].label}
  </b>
);
const amountText = (amount: number | null) =>
  amount === null ? "Sem valor" : formatMoney(amount);

/** Traz a lista de um arquivo. Repetir não duplica nem desfaz mudanças. */
function ImportList({ done }: { done: Refresh }) {
  const { busy, error, run } = useDeskAction();
  const [result, setResult] = useState("");
  const read = (file: File) =>
    run(async () => {
      setResult("");
      const added = await importPastSales(readPastSalesFile(await file.text()));
      setResult(
        added.customers + added.orders === 0
          ? "Tudo desse arquivo já estava aqui."
          : `Entraram ${count(added.customers, "cliente", "clientes")} e ${count(added.orders, "pedido", "pedidos")}.`,
      );
      await done();
    });
  return (
    <div className="ad-stack">
      <label className="hr-button ad-start ad-upload" aria-disabled={busy}>
        <Upload size={20} aria-hidden="true" />
        {busy ? "Trazendo…" : "Trazer lista de um arquivo"}
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void read(file);
          }}
        />
      </label>
      <Fail text={error} />
      {result && (
        <p className="hr-note" role="status">
          {result}
        </p>
      )}
    </div>
  );
}

function Order({ order, done }: { order: PastOrder; done: Refresh }) {
  const [status, setStatus] = useState(order.status);
  const [amount, setAmount] = useState(order.amount?.toString() ?? "");
  const [orderedOn, setOrderedOn] = useState(order.orderedOn ?? "");
  const [note, setNote] = useState(order.note ?? "");
  const { busy, error, run } = useDeskAction();
  const value = amount === "" ? null : Number(amount);
  const changed =
    status !== order.status ||
    value !== order.amount ||
    orderedOn !== (order.orderedOn ?? "") ||
    note.trim() !== (order.note ?? "").trim();
  return (
    <li>
      <form
        className="hr-panel ad-past-order"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await savePastOrder(order.number, {
              status,
              amount: value,
              orderedOn: orderedOn || null,
              note,
            });
            await done();
          });
        }}
      >
        <header>
          <div>
            <h3>{order.piece}</h3>
            <p>
              Pedido {order.number}
              {order.orderedOn
                ? `, ${formatDate(order.orderedOn)}`
                : ", sem data"}
              {order.pieces > 1 && `, ${order.pieces} peças`}
              {order.scale && `, ${order.scale}`}
            </p>
          </div>
          <strong>{amountText(order.amount)}</strong>
        </header>
        <label>
          Situação
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as PastStatus)}
          >
            {PAST_STATUS_ORDER.map((key) => (
              <option key={key} value={key}>
                {PAST_STATUS[key]}
              </option>
            ))}
          </select>
        </label>
        <div className="ad-two">
          <label>
            Valor (R$)
            <input
              type="number"
              inputMode="decimal"
              min="0.01"
              max="99999"
              step="0.01"
              placeholder="Não sei"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </label>
          <label>
            Data do pedido
            <input
              type="date"
              value={orderedOn}
              onChange={(event) => setOrderedOn(event.target.value)}
            />
          </label>
        </div>
        <label>
          Anotação
          <textarea
            rows={note.length > 160 ? 5 : 2}
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <Fail text={error} />
        {changed && (
          <button type="submit" className="hr-button ad-start" disabled={busy}>
            {busy ? "Salvando…" : "Salvar pedido"}
          </button>
        )}
      </form>
    </li>
  );
}

function CustomerNote({ view, done }: { view: PastView; done: Refresh }) {
  const { customer } = view;
  const [problem, setProblem] = useState(customer.problem);
  const [note, setNote] = useState(customer.note ?? "");
  const { busy, error, run } = useDeskAction();
  const changed =
    problem !== customer.problem ||
    note.trim() !== (customer.note ?? "").trim();
  return (
    <form
      className="hr-panel ad-note"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await savePastCustomer(customer.id, problem, note);
          await done();
        });
      }}
    >
      <label className="ad-switch">
        <input
          type="checkbox"
          checked={problem}
          onChange={(event) => setProblem(event.target.checked)}
        />
        Reclamação aberta
      </label>
      <label>
        Anotação da equipe
        <textarea
          rows={6}
          maxLength={2000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <Fail text={error} />
      {changed && (
        <button type="submit" className="hr-button ad-start" disabled={busy}>
          {busy ? "Salvando…" : "Salvar"}
        </button>
      )}
    </form>
  );
}

/** Mensagem pronta para colar no direct. A equipe ajusta antes de mandar. */
function Message({ text }: { text: string }) {
  const [message, setMessage] = useState(text);
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };
  return (
    <section className="hr-panel ad-message">
      <label>
        Mensagem pronta
        <textarea
          rows={7}
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            setCopied(null);
          }}
        />
      </label>
      <button type="button" className="hr-button ad-start" onClick={copy}>
        <Copy size={20} aria-hidden="true" />
        Copiar mensagem
      </button>
      <p className="hr-note" role="status">
        {copied === "done"
          ? "Copiada. Agora é só colar no direct."
          : copied === "failed"
            ? "Não deu para copiar. Selecione o texto e copie."
            : "Nada é enviado sozinho. Leia e ajuste antes de mandar."}
      </p>
    </section>
  );
}

function PastCustomer({ view, done }: { view: PastView; done: Refresh }) {
  const { customer, orders } = view;
  const message = pastMessage(view);
  const pending = orders.filter(
    (order) => pastGroupOf(order.status) === "to_deliver",
  );
  return (
    <div className="ad-person-page">
      <Link className="hr-link hr-back" to={adminPath("antigas")}>
        Voltar às vendas antigas
      </Link>
      <header className="ad-past-head">
        <h2>{customer.name}</h2>
        <div className="ad-past-tags">
          {PAST_GROUP_ORDER.filter((key) => view.groups.has(key)).map((key) => (
            <GroupTag key={key} group={key} />
          ))}
        </div>
        {customer.city && <p>{customer.city}</p>}
        {customer.instagram && (
          <a
            className="hr-link ad-icon-link"
            href={`https://www.instagram.com/${encodeURIComponent(customer.instagram)}/`}
            target="_blank"
            rel="noreferrer"
          >
            <Instagram size={20} aria-hidden="true" />@{customer.instagram}
          </a>
        )}
      </header>
      <Figures
        items={[
          {
            label: "Comprou",
            value: formatMoney(view.total),
            note:
              view.unpriced > 0
                ? `${count(view.unpriced, "pedido", "pedidos")} sem valor`
                : undefined,
          },
          { label: "Pedidos", value: coinText(orders.length) },
          {
            label: "Falta entregar",
            value: coinText(pending.length),
            note: pending.length > 0 ? formatMoney(pastTotal(pending)) : "Nada",
          },
        ]}
      />
      <div className="ad-split">
        <Block title="Pedidos">
          {orders.length === 0 ? (
            <Empty>Nenhum pedido registrado na lista antiga.</Empty>
          ) : (
            <ul className="ad-stack">
              {orders.map((order) => (
                <Order key={JSON.stringify(order)} order={order} done={done} />
              ))}
            </ul>
          )}
        </Block>
        <aside>
          <CustomerNote
            key={`${customer.problem}-${customer.note ?? ""}`}
            view={view}
            done={done}
          />
          {message && <Message key={message} text={message} />}
        </aside>
      </div>
    </div>
  );
}

function Row({ view }: { view: PastView }) {
  const { customer, orders } = view;
  const main = PAST_GROUP_ORDER.find((key) => view.groups.has(key));
  const pieces = orders.map((order) => order.piece).join(", ");
  return (
    <tr>
      <td>
        <span>
          <Link to={`?cliente=${customer.id}`}>{customer.name}</Link>
          <span className="ad-past-pieces">
            {pieces || "Nenhum pedido registrado"}
          </span>
        </span>
      </td>
      <td data-label="Situação">
        {main ? <GroupTag group={main} /> : "Sem pedido"}
      </td>
      <td data-label="Pedidos">{orders.length || "Nenhum"}</td>
      <td data-label="Comprou">
        {view.total > 0 ? formatMoney(view.total) : "Sem valor"}
      </td>
      <td data-label="Último pedido">
        {view.lastOrderOn ? formatDate(view.lastOrderOn) : "Sem data"}
      </td>
    </tr>
  );
}

/** Clientes de antes do site. Os filtros e a ficha aberta ficam no endereço. */
export function PastSalesDesk() {
  const { query, views, refresh } = usePastSales();
  const [params, setParams] = useSearchParams();
  const [limit, setLimit] = useState(VISIBLE);
  if (query.isError)
    return (
      <LoadError
        what="A lista de vendas antigas"
        retry={() => void query.refetch()}
      />
    );
  if (query.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando vendas antigas"
      />
    );
  if (views.length === 0)
    return (
      <div className="hr-panel">
        <p>
          A lista ainda está vazia. Escolha o arquivo com os clientes e pedidos
          antigos; só a equipe vê.
        </p>
        <ImportList done={refresh} />
      </div>
    );

  const open = views.find((view) => view.customer.id === params.get("cliente"));
  if (open)
    return <PastCustomer key={open.customer.id} view={open} done={refresh} />;

  const search = params.get("busca") ?? "";
  const group =
    PAST_GROUP_ORDER.find((key) => key === params.get("situacao")) ?? null;
  const sort =
    (Object.keys(PAST_SORTS) as PastSort[]).find(
      (key) => key === params.get("ordem"),
    ) ?? "newest";
  const set = (key: string, value: string) => {
    setLimit(VISIBLE);
    setParams(
      (current) => {
        if (value) current.set(key, value);
        else current.delete(key);
        return current;
      },
      { replace: true },
    );
  };
  const matching = findPastSales(views, search, null, sort);
  const found = group
    ? matching.filter((view) => view.groups.has(group))
    : matching;
  const orders = views.flatMap((view) => view.orders);
  const inGroup = (key: PastGroup) =>
    orders.filter((order) => pastGroupOf(order.status) === key);
  const toDeliver = inGroup("to_deliver");
  const shipped = inGroup("shipped");
  return (
    <div className="ad-board">
      <Figures
        items={[
          {
            label: "Clientes antigos",
            value: coinText(views.length),
            note: count(orders.length, "pedido", "pedidos"),
          },
          {
            label: "Vendido",
            value: formatMoney(pastTotal(orders)),
            note: `${count(
              views.reduce((sum, view) => sum + view.unpriced, 0),
              "pedido",
              "pedidos",
            )} sem valor`,
          },
          {
            label: "Falta entregar",
            value: count(toDeliver.length, "pedido", "pedidos"),
            note: formatMoney(pastTotal(toDeliver)),
          },
          {
            label: "Enviado, falta confirmar",
            value: count(shipped.length, "pedido", "pedidos"),
            note: formatMoney(pastTotal(shipped)),
          },
        ]}
      />
      <div className="ad-tools">
        <label className="ad-search">
          <span className="sr-only">Buscar venda antiga</span>
          <input
            type="search"
            placeholder="Nome, @, peça ou número"
            value={search}
            onChange={(event) => set("busca", event.target.value)}
          />
        </label>
        <select
          aria-label="Ordenar por"
          value={sort}
          onChange={(event) => set("ordem", event.target.value)}
        >
          {Object.entries(PAST_SORTS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div
        className="ad-segments"
        role="group"
        aria-label="Situação das vendas antigas"
      >
        <button
          type="button"
          aria-pressed={group === null}
          onClick={() => set("situacao", "")}
        >
          <b>{matching.length}</b>
          Todos
        </button>
        {PAST_GROUP_ORDER.map((key) => (
          <button
            key={key}
            type="button"
            data-status={PAST_GROUPS[key].tone}
            aria-pressed={group === key}
            onClick={() => set("situacao", key)}
          >
            <b>{matching.filter((view) => view.groups.has(key)).length}</b>
            {PAST_GROUPS[key].label}
          </button>
        ))}
      </div>
      {found.length === 0 ? (
        <Empty>
          Nenhum cliente com esses filtros.{" "}
          <button
            type="button"
            className="hr-link"
            onClick={() => setParams({}, { replace: true })}
          >
            Limpar filtros
          </button>
        </Empty>
      ) : (
        <>
          <table className="ad-table ad-past">
            <caption className="sr-only">Clientes antigos</caption>
            <thead>
              <tr>
                {[
                  "Cliente",
                  "Situação",
                  "Pedidos",
                  "Comprou",
                  "Último pedido",
                ].map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {found.slice(0, limit).map((view) => (
                <Row key={view.customer.id} view={view} />
              ))}
            </tbody>
          </table>
          <div className="ad-foot">
            <p role="status">
              {Math.min(limit, found.length)} de{" "}
              {count(found.length, "cliente", "clientes")}
            </p>
            {found.length > limit && (
              <button
                type="button"
                className="hr-button"
                onClick={() => setLimit(limit + VISIBLE)}
              >
                Mostrar mais {Math.min(VISIBLE, found.length - limit)}
              </button>
            )}
          </div>
        </>
      )}
      <ImportList done={refresh} />
    </div>
  );
}
