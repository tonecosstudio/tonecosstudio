import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AccountData } from "@/hooks/useAccountData";
import {
  applyTonecosCoinsToQuote,
  removeTonecosCoinsFromQuote,
} from "@/services/coins/tonecos-coins-service";
import { tonecosCoinsErrorText } from "@/services/coins/tonecos-coins-error-text";
import { setExampleCoinsUsed } from "@/services/collector/account-example";
import {
  coinsOnOrder,
  loadCoinsOnOrders,
} from "@/services/collector/coins-on-order";
import type { CustomerCatalogQuote } from "@/services/customer/catalog-quote-service";
import { formatMoney } from "../ranks";
import { paymentStep } from "./payment-step";

/** Coins como parte do pagamento. Some quando o recurso está desligado ou não se aplica. */
export function UseCoins({
  quote,
  data,
  onChange,
}: {
  quote: CustomerCatalogQuote;
  data: AccountData;
  onChange: () => void;
}) {
  const { example, coinsRules } = data;
  const enabled = useQuery({
    queryKey: ["coins-on-orders"],
    queryFn: () => (example ? true : loadCoinsOnOrders()),
    staleTime: 60_000,
  });
  const [typed, setTyped] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const used = quote.coinAmountApplied;
  const balance = data.account.data?.coinsBalance ?? 0;
  const { due, max, open, later } = coinsOnOrder(
    quote,
    balance,
    coinsRules?.usageCapPercent ?? 0,
  );
  if (!coinsRules || (!enabled.data && used === 0)) return null;
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      setTyped(null);
      onChange();
    } catch (reason) {
      setError(tonecosCoinsErrorText(reason));
    } finally {
      setBusy(false);
    }
  };
  if (used > 0) {
    if (!open) return null;
    return (
      <div className="hr-panel ac-coins">
        <h2>{used.toLocaleString("pt-BR")} Coins neste pedido</h2>
        <p>
          Você economizou {formatMoney(used)}. Enquanto você não envia o
          pagamento, dá para voltar atrás.
        </p>
        {error && (
          <p className="hr-error" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="hr-link"
          disabled={busy}
          onClick={() =>
            void run(() =>
              import.meta.env.DEV && example
                ? Promise.resolve(setExampleCoinsUsed(quote.id, 0))
                : removeTonecosCoinsFromQuote(quote.id),
            )
          }
        >
          {busy ? "Devolvendo…" : "Devolver ao meu saldo"}
        </button>
      </div>
    );
  }
  if (later && balance >= 1) {
    return (
      <div className="hr-panel ac-coins">
        <h2>Seus Coins entram no restante</h2>
        <p>
          A entrada é paga em dinheiro. Depois dela, você pode abater até{" "}
          {coinsRules.usageCapPercent}% da peça com Coins.
        </p>
      </div>
    );
  }
  if (!open || max < 1) return null;
  const amount = Math.min(typed ?? max, max);
  return (
    <div className="hr-panel ac-coins">
      <h2>Pagar parte com Coins</h2>
      <label>
        <span>
          <b>{amount.toLocaleString("pt-BR")}</b> Coins
        </span>
        <input
          type="range"
          min="1"
          max={max}
          value={amount}
          aria-valuetext={`${amount} Coins, falta ${formatMoney(due - amount)}`}
          onChange={(event) => setTyped(Number(event.target.value))}
        />
      </label>
      <dl className="hr-summary" aria-live="polite">
        <div>
          <dt>De</dt>
          <dd>{formatMoney(due)}</dd>
        </div>
        <div>
          <dt>Por</dt>
          <dd>{formatMoney(due - amount)}</dd>
        </div>
      </dl>
      {paymentStep(quote).ready && (
        <p className="hr-note">
          O valor muda, então a equipe envia novos dados para pagar. Se você já
          pagou, não use Coins agora.
        </p>
      )}
      {error && (
        <p className="hr-error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="hr-button"
        disabled={busy}
        onClick={() =>
          void run(() =>
            import.meta.env.DEV && example
              ? Promise.resolve(setExampleCoinsUsed(quote.id, amount))
              : applyTonecosCoinsToQuote({ quoteId: quote.id, amount }),
          )
        }
      >
        {busy ? "Aplicando…" : `Usar ${amount.toLocaleString("pt-BR")} Coins`}
      </button>
    </div>
  );
}
