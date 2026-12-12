import { useState } from "react";
import { calculateDepositForPrice } from "@/services/pricing/pricing-settings-service";
import { calculateCoinsForOrder } from "@/services/coins/coins-rules-service";
import { usePricingSettings } from "@/hooks/usePricingSettings";
import { useCoinsRules } from "@/hooks/useCoinsRules";
import { FallbackNotice } from "./FallbackNotice";

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

/** Benefícios extras por nível — só os que existem na decisão do dono. */
const LEVEL_EXTRA: Partial<Record<string, string>> = {
  GUARDIÃO: "Voto nas próximas coleções.",
  MESTRE: "Desconto em extras e frete grátis.",
  IMORTAL: "Brinde exclusivo do nível.",
};

/**
 * Simulador de Coins — dentro da seção TONART Coins da Home.
 *
 * Entrada escalonada e regras de cashback/teto vêm do Supabase
 * system_settings (usePricingSettings / useCoinsRules). Sem as regras
 * configuradas, o simulador não inventa percentuais: fica indisponível e
 * o orçamento confirma os valores. Cashback vale para pedido avulso; nos
 * planos de coleção vale o bônus do plano, sem somar.
 */
export function CoinsSimulator() {
  const pricing = usePricingSettings();
  const coins = useCoinsRules();
  const [amount, setAmount] = useState("300");
  const [pieces, setPieces] = useState("0");
  const value = Number(amount);
  const received = Number(pieces);
  const valid =
    amount.trim() !== "" &&
    Number.isFinite(value) &&
    value >= 50 &&
    value <= 20000 &&
    pieces.trim() !== "" &&
    Number.isInteger(received) &&
    received >= 0 &&
    received <= 36;

  if (pricing.isPending || coins.isPending) {
    return (
      <p role="status" className="mt-6 text-sm text-[hsl(0,0%,70%)]">
        Carregando simulador…
      </p>
    );
  }

  if (pricing.isError || coins.isError || !pricing.data || !coins.data) {
    return (
      <p className="mt-6 text-sm leading-6 text-[hsl(0,0%,70%)]">
        Simulador indisponível no momento. Valores confirmados no orçamento.
      </p>
    );
  }

  const entry = valid ? calculateDepositForPrice(value, pricing.data) : null;
  const simulation = valid
    ? calculateCoinsForOrder({
        value,
        piecesReceived: received,
        rules: coins.data.rules,
      })
    : null;
  const fromLocalFallback =
    coins.data.source === "local-fallback" ||
    pricing.data.depositTiersSource === "local-fallback";
  const levelExtra =
    simulation && LEVEL_EXTRA[simulation.level.name]
      ? ` ${LEVEL_EXTRA[simulation.level.name]}`
      : "";

  return (
    <details className="mt-6 border-t border-[hsl(0,0%,15%)] pt-2">
      <summary
        className={
          "min-h-11 cursor-pointer py-3 text-xs text-[hsl(0,0%,75%)] " + focus
        }
      >
        Simule seu cashback
      </summary>
      <div className="mt-2 max-w-lg space-y-4 pb-3 text-sm text-[hsl(0,0%,70%)]">
        {fromLocalFallback && <FallbackNotice />}
        <label
          htmlFor="coins-value"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <span>Valor da peça (R$)</span>
          <input
            id="coins-value"
            type="number"
            inputMode="decimal"
            min="50"
            max="20000"
            step="10"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={!valid}
            aria-describedby="coins-result"
            className={
              "min-h-11 w-32 border border-[hsl(0,0%,25%)] bg-[hsl(0,0%,7%)] px-3 text-base text-white " +
              focus
            }
          />
        </label>
        <label
          htmlFor="coins-pieces"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <span>Peças já recebidas</span>
          <input
            id="coins-pieces"
            type="number"
            inputMode="numeric"
            min="0"
            max="36"
            step="1"
            value={pieces}
            onChange={(event) => setPieces(event.target.value)}
            aria-invalid={!valid}
            aria-describedby="coins-result"
            className={
              "min-h-11 w-32 border border-[hsl(0,0%,25%)] bg-[hsl(0,0%,7%)] px-3 text-base text-white " +
              focus
            }
          />
        </label>
        <p
          id="coins-result"
          aria-live="polite"
          className="border-l-2 border-[hsl(var(--gold-accent))] pl-3 leading-7"
        >
          {valid && entry !== null && simulation
            ? `${currency.format(entry)} de entrada + ${currency.format(value - entry)} na finalização · ${simulation.cashbackCoins} Coins de cashback (${simulation.cashbackPercent}% do valor da peça) · nível ${simulation.level.name}${levelExtra} · teto de ${simulation.capCoins} Coins nesta peça.`
            : "Informe um valor entre R$50 e R$20.000 e de 0 a 36 peças recebidas."}
        </p>
        <p className="text-xs leading-6 text-[hsl(0,0%,60%)]">
          Cashback válido para pedido avulso. Nos planos de coleção vale o bônus
          do plano ({coins.data.rules.planBonusPerPiece} Coins por peça) e os
          dois não se somam. 1 Coin equivale a R$ 1 em ofertas elegíveis.
        </p>
      </div>
    </details>
  );
}
