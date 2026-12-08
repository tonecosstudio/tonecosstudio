import { useState } from "react";
import { PUBLIC_ROUTES } from "@/config/routes";
import { calculateDepositForPrice } from "@/services/pricing/pricing-settings-service";
import { calculateCoinsForOrder } from "@/services/coins/coins-rules-service";
import { usePricingSettings } from "@/hooks/usePricingSettings";
import { useCoinsRules } from "@/hooks/useCoinsRules";
import { resolveNovaHomePricing } from "./novaHomePricing";
import { FallbackNotice } from "@/components/arcade/FallbackNotice";
import type { useArcadeSounds } from "./useArcadeSounds";
import { Gold, NovaHomeSectionTitle } from "./NovaHomeSectionTitle";
import { NovaHomeLevels } from "./NovaHomeLevels";

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

const PRESETS = [250, 300, 500, 880, 1500];

/**
 * TONART Coins — seção da Nova Home, fiel ao concept: as 3 regras
 * (cashback, bônus de coleção, teto de 40%), o simulador de entrada e
 * Coins sempre visível (com presets e o controle de peças recebidas) e
 * a barra de níveis de colecionador, sincronizada com o simulador.
 *
 * Entrada escalonada e regras de cashback/teto vêm do Supabase
 * system_settings (usePricingSettings / useCoinsRules). Sem as regras
 * configuradas, o simulador não inventa percentuais: fica indisponível
 * e o orçamento confirma os valores. Cashback vale para pedido avulso;
 * nos planos de coleção vale o bônus do plano, sem somar.
 */
export function NovaHomeCoins({
  sounds,
}: {
  sounds: ReturnType<typeof useArcadeSounds>;
}) {
  const pricing = usePricingSettings();
  const coins = useCoinsRules();
  const [amount, setAmount] = useState("300");
  const [pieces, setPieces] = useState(0);
  const value = Number(amount);
  const valid =
    amount.trim() !== "" &&
    Number.isFinite(value) &&
    value >= 50 &&
    value <= 20000 &&
    Number.isInteger(pieces) &&
    pieces >= 0 &&
    pieces <= 36;

  const rules = coins.data?.rules;
  // Sem Supabase, a leitura de preços falha e o hook fica em erro: as
  // faixas do fallback local assumem (ver novaHomePricing.ts).
  const effectivePricing = resolveNovaHomePricing(pricing);
  const entry =
    valid && effectivePricing
      ? calculateDepositForPrice(value, effectivePricing)
      : null;
  const simulation =
    valid && rules
      ? calculateCoinsForOrder({ value, piecesReceived: pieces, rules })
      : null;
  const fromLocalFallback =
    coins.data?.source === "local-fallback" ||
    effectivePricing?.depositTiersSource === "local-fallback";
  const simulatorReady =
    !pricing.isPending &&
    !coins.isPending &&
    !coins.isError &&
    effectivePricing !== undefined &&
    coins.data !== undefined;

  return (
    <section
      id="coins"
      aria-label="TONART Coins e níveis"
      className="scroll-mt-24 border-y-[3px] border-[#26200f] bg-[#0d0b07] px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <NovaHomeSectionTitle
          tag="// TONART Coins"
          title={
            <>
              Toda peça rende <Gold>moeda</Gold>
              <br />
              para a próxima
            </>
          }
          intro="Coins são a moeda da casa: 1 Coin = R$ 1 de desconto. Você ganha comprando e usa para abater o valor das próximas peças."
        />
        <div className="grid items-start gap-10 lg:grid-cols-2">
          <div className="grid gap-4">
            <div className="flex gap-4 border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
              <span
                aria-hidden="true"
                className="flex h-[38px] w-[38px] flex-none items-center justify-center bg-[#f5b90d] text-[17px] font-bold text-[#191204]"
              >
                1
              </span>
              <div>
                <h3 className="text-[19px] font-semibold uppercase tracking-[0.05em] text-[#f7f1de]">
                  Ganhe com cashback
                </h3>
                <p className="mt-1 text-[16px] leading-[1.55] text-[#b3a888]">
                  Todo pedido avulso devolve{" "}
                  <b className="font-bold text-[#ffd94d]">
                    {rules ? `${rules.cashbackBasePercent}%` : "5%"} do valor em
                    Coins
                  </b>
                  . A partir de{" "}
                  <b className="font-bold text-[#ffd94d]">3 peças recebidas</b>,
                  o cashback sobe para{" "}
                  <b className="font-bold text-[#ffd94d]">
                    {rules ? `${rules.cashbackCollectorPercent}%` : "7%"}
                  </b>{" "}
                  — e chega a{" "}
                  <b className="font-bold text-[#ffd94d]">
                    {rules ? `${rules.cashbackLegendPercent}%` : "8%"}
                  </b>{" "}
                  nos níveis mais altos.
                </p>
              </div>
            </div>
            <div className="flex gap-4 border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
              <span
                aria-hidden="true"
                className="flex h-[38px] w-[38px] flex-none items-center justify-center bg-[#f5b90d] text-[17px] font-bold text-[#191204]"
              >
                2
              </span>
              <div>
                <h3 className="text-[19px] font-semibold uppercase tracking-[0.05em] text-[#f7f1de]">
                  Ganhe com as coleções
                </h3>
                <p className="mt-1 text-[16px] leading-[1.55] text-[#b3a888]">
                  Planos de coleção pagam bônus direto:{" "}
                  <b className="font-bold text-[#ffd94d]">
                    {rules ? `${rules.planBonusPerPiece} Coins` : "10 Coins"}{" "}
                    por peça
                  </b>{" "}
                  do plano — 30 no trimestral, 60 no semestral e 120 na coleção
                  completa.
                </p>
              </div>
            </div>
            <div className="flex gap-4 border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
              <span
                aria-hidden="true"
                className="flex h-[38px] w-[38px] flex-none items-center justify-center bg-[#f5b90d] text-[17px] font-bold text-[#191204]"
              >
                3
              </span>
              <div>
                <h3 className="text-[19px] font-semibold uppercase tracking-[0.05em] text-[#f7f1de]">
                  Use até 40% da peça
                </h3>
                <p className="mt-1 text-[16px] leading-[1.55] text-[#b3a888]">
                  Na próxima compra, seus Coins abatem{" "}
                  <b className="font-bold text-[#ffd94d]">
                    até {rules ? `${rules.usageCapPercent}%` : "40%"} do valor
                    da peça
                  </b>
                  . O restante você paga do jeito normal: entrada + saldo antes
                  do envio.
                </p>
              </div>
            </div>
          </div>

          <div
            className="border-2 border-[#f5b90d] bg-[#14110a] px-6 py-6 shadow-[8px_8px_0_rgba(245,185,13,0.14)]"
            aria-label="Simulador de entrada e Coins"
          >
            <h3
              className="mb-5 text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]"
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              ▸ Simulador de Coins
            </h3>
            {!simulatorReady ? (
              <p className="text-[15px] leading-[1.55] text-[#b3a888]">
                {pricing.isPending || coins.isPending
                  ? "Carregando simulador…"
                  : "Simulador indisponível no momento. Valores confirmados no orçamento."}
              </p>
            ) : (
              <>
                {fromLocalFallback && <FallbackNotice />}
                <label
                  htmlFor="nova-coins-value"
                  className="mb-2 mt-4 block text-[13px] font-semibold uppercase tracking-[0.12em] text-[#b3a888]"
                >
                  Valor da peça (R$)
                </label>
                <input
                  id="nova-coins-value"
                  type="number"
                  inputMode="numeric"
                  min="50"
                  max="20000"
                  step="10"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  onBlur={() => {
                    const parsed = Number(amount);
                    if (Number.isFinite(parsed)) {
                      setAmount(String(Math.min(20000, Math.max(50, parsed))));
                    } else {
                      setAmount("300");
                    }
                  }}
                  className={`w-full border-2 border-[#3a2f14] bg-[#070604] px-4 py-3 text-[16px] font-semibold text-[#f7f1de] focus:border-[#f5b90d] focus:outline-none ${focus}`}
                />
                <div
                  className="mt-3 flex flex-wrap gap-2"
                  role="group"
                  aria-label="Valores de referência rápidos"
                >
                  {PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setAmount(String(preset));
                        sounds.play("blip");
                      }}
                      className={`min-h-10 border-2 border-[#3a2f14] bg-[#0d0b07] px-3 text-[12.5px] font-bold tracking-[0.06em] text-[#b3a888] hover:border-[#b97e04] hover:text-[#ffd94d] ${focus}`}
                    >
                      {currency.format(preset)}
                    </button>
                  ))}
                </div>
                <label
                  htmlFor="nova-coins-pieces"
                  className="mb-2 mt-5 block text-[13px] font-semibold uppercase tracking-[0.12em] text-[#b3a888]"
                >
                  Peças já recebidas da TONART:{" "}
                  <span className="text-[14px] font-bold text-[#ffd94d]">
                    {pieces}
                  </span>
                </label>
                <input
                  id="nova-coins-pieces"
                  type="range"
                  min="0"
                  max="36"
                  step="1"
                  value={pieces}
                  onChange={(event) => setPieces(Number(event.target.value))}
                  className="w-full accent-[#f5b90d]"
                />
                <div className="mt-6 grid gap-3 border-t-2 border-dashed border-[#3a2f14] pt-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-[14px] uppercase tracking-[0.1em] text-[#b3a888]">
                      Sua entrada (Pix)
                    </span>
                    <span className="text-right text-[16px] font-bold text-[#f5b90d]">
                      {entry !== null ? currency.format(entry) : "—"}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-[14px] uppercase tracking-[0.1em] text-[#b3a888]">
                      Restante antes do envio
                    </span>
                    <span className="text-right text-[16px] font-bold text-[#f5b90d]">
                      {entry !== null ? (
                        <>
                          {currency.format(Math.max(0, value - entry))}
                          <small className="mt-1 block text-[11px] font-medium leading-[1.5] text-[#7d735c]">
                            Pix ou cartão, com a peça pronta
                          </small>
                        </>
                      ) : (
                        "—"
                      )}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-[14px] uppercase tracking-[0.1em] text-[#b3a888]">
                      Cashback deste pedido
                    </span>
                    <span className="text-right text-[16px] font-bold text-[#f5b90d]">
                      {simulation ? (
                        <>
                          {simulation.cashbackCoins.toLocaleString("pt-BR")}{" "}
                          Coins
                          <small className="mt-1 block text-[11px] font-medium leading-[1.5] text-[#7d735c]">
                            {simulation.cashbackPercent}% do valor da peça
                          </small>
                        </>
                      ) : (
                        "—"
                      )}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-[14px] uppercase tracking-[0.1em] text-[#b3a888]">
                      Seu nível
                    </span>
                    <span className="text-right text-[16px] font-bold uppercase text-[#f5b90d]">
                      {simulation ? simulation.level.name : "—"}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-[14px] uppercase tracking-[0.1em] text-[#b3a888]">
                      Teto de Coins nesta peça
                    </span>
                    <span className="text-right text-[16px] font-bold text-[#f5b90d]">
                      {simulation ? (
                        <>
                          {simulation.capCoins.toLocaleString("pt-BR")} Coins
                          <small className="mt-1 block text-[11px] font-medium leading-[1.5] text-[#7d735c]">
                            até {rules?.usageCapPercent ?? 40}% do valor
                          </small>
                        </>
                      ) : (
                        "—"
                      )}
                    </span>
                  </div>
                </div>
                <p className="mt-4 border-t border-dashed border-[#26200f] pt-3 text-[13.5px] leading-[1.5] text-[#7d735c]">
                  O cashback calculado aqui vale só para pedido avulso. Nos
                  planos de coleção, vale o bônus do plano — os dois não se
                  somam.
                </p>
              </>
            )}
          </div>
        </div>

        <p className="mt-8 text-center">
          <a
            href={PUBLIC_ROUTES.novaHomeAccount}
            onClick={() => sounds.play("blip")}
            className={`inline-flex min-h-12 items-center gap-2 border-2 border-[#f5b90d] px-5 text-sm font-bold uppercase tracking-[0.08em] text-[#ffd94d] hover:bg-[rgba(245,185,13,0.12)] ${focus}`}
          >
            Ver minha conta ▸
          </a>
        </p>

        <NovaHomeLevels
          rules={rules}
          source={coins.data?.source}
          activePieces={pieces}
        />
      </div>
    </section>
  );
}
