import { FallbackNotice } from "@/components/arcade/FallbackNotice";
import type { PricingSettings } from "@/services/pricing/pricing-settings-service";
import type { CoinsRulesWithSource } from "@/hooks/useCoinsRules";

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/**
 * Informações e condições — seção recolhida no final da Nova Home,
 * fiel ao concept: só o <details> "Informações e condições", sem
 * título grande. As condições sensíveis (prazo de 7 dias, desistência
 * virando Coins) só aparecem aqui, nunca na página principal. Valores
 * vêm dos serviços comerciais (banco primeiro, fallback local com
 * aviso); sem os valores carregados, a seção não inventa números.
 */
export function NovaHomeTerms({
  pricing,
  coins,
}: {
  pricing?: Pick<PricingSettings, "depositTiers" | "depositTiersSource">;
  coins?: CoinsRulesWithSource;
}) {
  const tiers = pricing?.depositTiers;
  const rules = coins?.rules;
  const fromLocalFallback =
    pricing?.depositTiersSource === "local-fallback" ||
    coins?.source === "local-fallback";

  return (
    <section
      id="informacoes"
      aria-label="Informações e condições"
      className="px-5 pb-14 sm:px-8"
    >
      <div className="mx-auto max-w-6xl">
        <details className="nova-terms border-2 border-[#26200f] bg-[#0d0b07]">
          <summary className="flex min-h-12 cursor-pointer list-none items-center px-5 py-4 text-[14px] font-semibold uppercase tracking-[0.12em] text-[#b3a888] hover:text-[#ffd94d] [&::-webkit-details-marker]:hidden">
            Informações e condições
            <span
              aria-hidden="true"
              className="nova-terms-sign ml-auto text-[20px] font-bold text-[#f5b90d]"
            />
          </summary>
          <div className="px-5 pb-5 text-[15px] leading-[1.55] text-[#7d735c]">
            {!tiers || !rules ? (
              <p>Condições em atualização — confirme cada caso no orçamento.</p>
            ) : (
              <>
                {fromLocalFallback && <FallbackNotice />}
                <p className="mb-3">
                  <strong className="font-bold text-[#b3a888]">Entrada:</strong>{" "}
                  a entrada é fixa por faixa de valor (
                  {currency.format(tiers.tier1Amount)} até{" "}
                  {currency.format(tiers.tier1MaxPrice)};{" "}
                  {currency.format(tiers.tier2Amount)} de{" "}
                  {currency.format(tiers.tier1MaxPrice + 1)} a{" "}
                  {currency.format(tiers.tier2MaxPrice)};{" "}
                  {currency.format(tiers.tier3Amount)} acima de{" "}
                  {currency.format(tiers.tier2MaxPrice)}) e é paga somente via
                  Pix. Ela garante a vaga da sua peça na produção e é a única
                  entrada do pedido — não há parcelamento durante a produção.
                </p>
                <p className="mb-3">
                  <strong className="font-bold text-[#b3a888]">
                    Peça pronta:
                  </strong>{" "}
                  com a peça pronta, o restante deve ser quitado em até 7 dias
                  (Pix ou cartão) para que o envio seja feito. Após esse prazo,
                  a peça pode ser destinada à pronta-entrega e o valor da
                  entrada é convertido em TONART Coins para você usar em um novo
                  pedido.
                </p>
                <p className="mb-3">
                  <strong className="font-bold text-[#b3a888]">
                    Desistência:
                  </strong>{" "}
                  se você desistir do pedido, o valor pago de entrada é
                  convertido em TONART Coins (
                  {currency.format(tiers.tier1Amount)},{" "}
                  {currency.format(tiers.tier2Amount)} ou{" "}
                  {currency.format(tiers.tier3Amount)}, conforme a faixa), sem
                  perda do valor.
                </p>
                <p className="mb-3">
                  <strong className="font-bold text-[#b3a888]">
                    TONART Coins:
                  </strong>{" "}
                  1 Coin = R$ 1 de desconto. O uso é limitado a{" "}
                  {rules.usageCapPercent}% do valor de cada peça. Nos planos de
                  coleção, o bônus do plano substitui o cashback do pedido (os
                  dois não se somam). Peças recebidas antes do lançamento do
                  sistema contam para o seu nível, mas brindes de nível valem a
                  partir da próxima peça entregue.
                </p>
                <p>
                  <strong className="font-bold text-[#b3a888]">
                    Produção:
                  </strong>{" "}
                  as peças são artesanais e feitas sob encomenda; prazos de
                  produção e envio são combinados no atendimento, caso a caso.
                </p>
              </>
            )}
          </div>
        </details>
      </div>
    </section>
  );
}
