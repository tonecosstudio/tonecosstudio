import type { DepositTiers } from "@/services/pricing/pricing-settings-service";
import { Gold, NovaHomeSectionTitle } from "./NovaHomeSectionTitle";

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/**
 * Como funciona — seção da Nova Home, fiel ao concept: 4 fases
 * (STAGE 1–4) e a tabela de entrada escalonada (R$ 50 / R$ 100 /
 * R$ 200, só via Pix). Valores vêm do serviço de preços (banco
 * primeiro, fallback local); sem as faixas, o passo 2 fica genérico e
 * a tabela não é exibida — nenhum valor é inventado.
 */
export function NovaHomeHowItWorks({
  depositTiers,
}: {
  depositTiers?: DepositTiers;
}) {
  const tiers = depositTiers
    ? [
        {
          range: `Peças até ${currency.format(depositTiers.tier1MaxPrice)}`,
          amount: depositTiers.tier1Amount,
        },
        {
          range: `Peças de ${currency.format(depositTiers.tier1MaxPrice + 1)} a ${currency.format(depositTiers.tier2MaxPrice)}`,
          amount: depositTiers.tier2Amount,
        },
        {
          range: `Peças acima de ${currency.format(depositTiers.tier2MaxPrice)}`,
          amount: depositTiers.tier3Amount,
        },
      ]
    : [];

  return (
    <section
      id="como-funciona"
      aria-label="Como funciona"
      className="scroll-mt-24 border-y-[3px] border-[#26200f] bg-[#0d0b07] px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <NovaHomeSectionTitle
          tag="// How to play"
          title={
            <>
              Do pedido à prateleira
              <br />
              em <Gold>4 fases</Gold>
            </>
          }
          intro="Sem ficha infinita e sem continuar pagando no escuro: você entra com um valor fixo, acompanha a produção e só paga o restante com a peça pronta."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <article className="relative border-2 border-[#3a2f14] bg-[#14110a] px-5 pb-6 pt-6">
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 top-0 h-[6px] bg-[repeating-linear-gradient(90deg,#f5b90d_0_14px,transparent_14px_22px)] opacity-85"
            />
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
              Stage 1
            </p>
            <h3 className="mt-4 text-[21px] font-semibold uppercase leading-[1.3] tracking-[0.04em] text-[#f7f1de]">
              Escolha o personagem
            </h3>
            <p className="mt-2 text-[16px] leading-[1.55] text-[#b3a888]">
              Chama no direct do Instagram, conta quem você quer e em qual
              escala. A gente monta a proposta da sua peça.
            </p>
          </article>
          <article className="relative border-2 border-[#3a2f14] bg-[#14110a] px-5 pb-6 pt-6">
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 top-0 h-[6px] bg-[repeating-linear-gradient(90deg,#f5b90d_0_14px,transparent_14px_22px)] opacity-85"
            />
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
              Stage 2
            </p>
            <h3 className="mt-4 text-[21px] font-semibold uppercase leading-[1.3] tracking-[0.04em] text-[#f7f1de]">
              Entrada via Pix
            </h3>
            <p className="mt-2 text-[16px] leading-[1.55] text-[#b3a888]">
              Uma entrada fixa e baixa garante sua vaga na produção:{" "}
              {tiers.length === 3 ? (
                <b className="font-bold text-[#ffd94d]">
                  {currency.format(tiers[0].amount)},{" "}
                  {currency.format(tiers[1].amount)} ou{" "}
                  {currency.format(tiers[2].amount)}
                </b>
              ) : (
                <b className="font-bold text-[#ffd94d]">
                  valor confirmado no orçamento
                </b>
              )}
              , conforme o valor da peça. Só Pix, sem enrolação.
            </p>
          </article>
          <article className="relative border-2 border-[#3a2f14] bg-[#14110a] px-5 pb-6 pt-6">
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 top-0 h-[6px] bg-[repeating-linear-gradient(90deg,#f5b90d_0_14px,transparent_14px_22px)] opacity-85"
            />
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
              Stage 3
            </p>
            <h3 className="mt-4 text-[21px] font-semibold uppercase leading-[1.3] tracking-[0.04em] text-[#f7f1de]">
              Produção artesanal
            </h3>
            <p className="mt-2 text-[16px] leading-[1.55] text-[#b3a888]">
              Sua peça é modelada, impressa e pintada à mão, uma a uma. É
              trabalho de bancada, não de prateleira de loja.
            </p>
          </article>
          <article className="relative border-2 border-[#3a2f14] bg-[#14110a] px-5 pb-6 pt-6">
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 top-0 h-[6px] bg-[repeating-linear-gradient(90deg,#f5b90d_0_14px,transparent_14px_22px)] opacity-85"
            />
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
              Stage 4
            </p>
            <h3 className="mt-4 text-[21px] font-semibold uppercase leading-[1.3] tracking-[0.04em] text-[#f7f1de]">
              Restante e envio
            </h3>
            <p className="mt-2 text-[16px] leading-[1.55] text-[#b3a888]">
              Peça pronta, você quita o restante —{" "}
              <b className="font-bold text-[#ffd94d]">Pix ou cartão</b> — e ela
              parte embalada com cuidado para qualquer lugar do Brasil.
            </p>
          </article>
        </div>
        {tiers.length === 3 ? (
          <div
            className="mt-6 border-2 border-[#3a2f14] bg-[#14110a]"
            role="table"
            aria-label="Tabela de entrada por faixa de valor da peça"
          >
            {tiers.map((tier, index) => (
              <div
                key={tier.range}
                className={`flex flex-wrap items-center justify-between gap-4 px-5 py-4 ${
                  index < tiers.length - 1 ? "border-b-2 border-[#26200f]" : ""
                }`}
              >
                <span className="text-[15px] font-semibold uppercase tracking-[0.08em] text-[#f7f1de]">
                  {tier.range}
                </span>
                <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#7d735c]">
                  Entrada via Pix
                </span>
                <span className="text-[19px] font-bold text-[#f5b90d]">
                  {currency.format(tier.amount)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
