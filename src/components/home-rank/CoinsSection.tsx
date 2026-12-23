import { useState } from "react";
import type { CoinsRules } from "@/services/coins/coins-rules-service";
import { cashbackForRank, type RankLetter } from "@/services/collector/rank-points";
import {
  calculateDepositForPrice,
  type DepositTiers,
} from "@/services/pricing/pricing-settings-service";
import { isTonartCoinsPubliclyVisible } from "@/config/tonart-launch-visibility";
import { formatMoney } from "./ranks";

const PRESETS = [250, 500, 880, 1500];
const MIN = 50;
const MAX = 20000;

export function CoinsSection({
  rank,
  rules,
  pricing,
}: {
  rank: RankLetter;
  rules?: CoinsRules;
  pricing?: { defaultDepositAmount: number; depositTiers?: DepositTiers };
}) {
  const [amount, setAmount] = useState("500");
  const value = Number(amount);
  const valid = amount !== "" && value >= MIN && value <= MAX;
  const coins =
    valid && rules
      ? Math.round((value * cashbackForRank(rank, rules)) / 100)
      : null;
  const deposit =
    valid && pricing ? calculateDepositForPrice(value, pricing) : null;

  return (
    <section id="coins" className="hr-section hr-white" aria-labelledby="hr-coins">
      <div className="hr-wrap hr-coins">
        <div>
          <h2 id="hr-coins">Uma peça ajuda a pagar a próxima</h2>
          <p className="hr-lead">
            Parte do valor de cada pedido volta em TONART Coins. Cada Coin vale
            R$ 1 de desconto.
          </p>
          <dl className="hr-rules">
            <div>
              <dt>Ganhe comprando</dt>
              <dd>
                {rules
                  ? `De ${rules.cashbackBasePercent}% a ${rules.cashbackLegendPercent}% do valor da peça avulsa, conforme o seu rank.`
                  : "Percentual confirmado no orçamento."}
              </dd>
            </div>
            <div>
              <dt>Ganhe com coleções</dt>
              <dd>
                {rules
                  ? `${rules.planBonusPerPiece} Coins por peça do plano, no lugar do cashback.`
                  : "Bônus confirmado no orçamento."}
              </dd>
            </div>
            <div>
              <dt>Use quando quiser</dt>
              <dd>
                {rules
                  ? `Pague até ${rules.usageCapPercent}% da próxima peça com Coins.`
                  : "Limite confirmado no orçamento."}
              </dd>
            </div>
          </dl>
          {!isTonartCoinsPubliclyVisible() && (
            <p className="hr-note">O saldo de Coins no site abre em breve.</p>
          )}
        </div>

        <form className="hr-calc" onSubmit={(event) => event.preventDefault()}>
          <h3>Simule um pedido</h3>
          <label htmlFor="hr-value">Valor da peça, em reais</label>
          <input
            id="hr-value"
            type="number"
            inputMode="numeric"
            min={MIN}
            max={MAX}
            step="10"
            value={amount}
            aria-invalid={!valid}
            aria-describedby="hr-value-help"
            onChange={(event) => setAmount(event.target.value)}
          />
          <p id="hr-value-help" className="hr-calc-help">
            {valid
              ? `Calculado no rank ${rank}, o mesmo do seu card.`
              : `Digite um valor entre ${formatMoney(MIN)} e ${formatMoney(MAX)}.`}
          </p>
          <div className="hr-presets" role="group" aria-label="Valores prontos">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={value === preset}
                onClick={() => setAmount(String(preset))}
              >
                {formatMoney(preset)}
              </button>
            ))}
          </div>
          <dl aria-live="polite">
            <div>
              <dt>Entrada no Pix</dt>
              <dd>{deposit === null ? "A confirmar" : formatMoney(deposit)}</dd>
            </div>
            <div>
              <dt>Restante, com a peça pronta</dt>
              <dd>
                {deposit === null
                  ? "A confirmar"
                  : formatMoney(Math.max(0, value - deposit))}
              </dd>
            </div>
            <div className="hr-calc-win">
              <dt>
                <i className="hr-coin" aria-hidden="true">
                  T
                </i>
                Você ganha
              </dt>
              <dd>
                {coins !== null
                  ? `${coins.toLocaleString("pt-BR")} Coins`
                  : "A confirmar"}
              </dd>
            </div>
          </dl>
        </form>
      </div>
    </section>
  );
}
