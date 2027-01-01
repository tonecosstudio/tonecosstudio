import { useState } from "react";
import { useDeskAction } from "@/hooks/useDesk";
import {
  startCollection,
  type DeskCollection,
} from "@/services/admin/desk/collections-desk-service";
import {
  addMonths,
  buildSchedule,
  firstMonth,
  monthLong,
} from "@/services/collections/collection-calendar";
import { parseMoney } from "@/services/admin/desk/order-lanes";
import type { AdminInbox } from "@/services/collector/collector-service";
import { formatMoney } from "../ranks";
import { Fail } from "./parts";

/** Confirma a assinatura: mostra que peça cai em cada mês antes de gravar. */
export function StartCollection({
  request,
  collection,
  onDone,
}: {
  request: AdminInbox["requests"][number];
  collection: DeskCollection;
  onDone: () => Promise<unknown>;
}) {
  const [start, setStart] = useState(() => firstMonth(collection));
  const [skip, setSkip] = useState<ReadonlySet<string>>(new Set());
  const [freight, setFreight] = useState("0");
  const shipping = parseMoney(freight);
  const { busy, error, run } = useDeskAction();
  const base = firstMonth(collection);
  const options = [
    ...new Set([
      addMonths(base, -1),
      ...Array.from({ length: 8 }, (_, index) => addMonths(base, index)),
    ]),
  ];
  const schedule = buildSchedule(collection.items, start, request.pieces, skip);
  const missing = schedule.length < request.pieces;
  const extra = collection.items.length - request.pieces;
  return (
    <div className="ad-begin">
      <label>
        Primeira peça em
        <select
          value={start}
          onChange={(event) => setStart(event.target.value)}
        >
          {options.map((month) => (
            <option key={month} value={month}>
              {monthLong(month)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Frete por peça (R$)
        <input
          inputMode="decimal"
          value={freight}
          onChange={(event) => setFreight(event.target.value)}
        />
      </label>
      {shipping !== null && (
        <p className="hr-note">
          O cliente paga{" "}
          {request.paymentMode === "monthly" && request.pieces > 1
            ? `${request.pieces}x de ${formatMoney(request.shownTotal / request.pieces + shipping)}`
            : formatMoney(request.shownTotal + shipping * request.pieces)}{" "}
          no Pix, com o frete. Ao confirmar, ele recebe um e-mail e paga pela
          conta dele.
        </p>
      )}
      <ol>
        {schedule.map(({ item, month }) => (
          <li key={item.id}>
            <b>{monthLong(month)}</b>
            <span>{item.label ?? item.name ?? "Personagem a definir"}</span>
            {skip.size < extra && (
              <button
                type="button"
                className="hr-link"
                onClick={() => setSkip(new Set([...skip, item.id]))}
              >
                Pular
              </button>
            )}
          </li>
        ))}
      </ol>
      {skip.size > 0 && (
        <button
          type="button"
          className="hr-link ad-start"
          onClick={() => setSkip(new Set())}
        >
          Desfazer peças puladas
        </button>
      )}
      <Fail
        text={
          error ||
          (missing ? "A coleção tem menos peças do que o cliente pediu." : "")
        }
      />
      <button
        type="button"
        className="hr-button ad-start"
        disabled={busy || missing || shipping === null}
        onClick={() =>
          void run(async () => {
            if (shipping === null) return;
            await startCollection(
              request,
              schedule.map(({ item, month }) => ({ itemId: item.id, month })),
              shipping,
            );
            await onDone();
          })
        }
      >
        {busy ? "Confirmando…" : "Confirmar assinatura"}
      </button>
    </div>
  );
}
