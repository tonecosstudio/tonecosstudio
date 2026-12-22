import type { DepositTiers } from "@/services/pricing/pricing-settings-service";

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

// Como funciona — Fase 2 da evolução em fases da LandingPage
// (folha LANCAMENTO-HOME-FASES-2026-12-21).
//
// Conteúdo migrado de src/components/nova-home/NovaHomeHowItWorks.tsx:
// as 4 fases do processo real da loja (escolha → entrada via Pix →
// produção artesanal → restante e envio com a peça pronta), com os
// títulos e textos da seção original. O visual é o da landing
// (escuro/dourado, superfícies neutras, tipografia limpa), não o arcade
// da NovaHome (bordas marrons, faixa tracejada, selo "Stage").
// Os valores de entrada vêm das settings do banco (usePricingSettings,
// chamado pela LandingPage) — sem fallback local: sem as faixas, o
// passo 2 fica genérico e a tabela não é exibida; nenhum valor é
// inventado.
export function LandingHowItWorks({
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

  const stages = [
    {
      label: "Fase 1",
      title: "Escolha o personagem",
      body: (
        <>
          Chama no direct do Instagram, conta quem você quer e em qual
          escala. A gente monta a proposta da sua peça.
        </>
      ),
    },
    {
      label: "Fase 2",
      title: "Entrada via Pix",
      body: (
        <>
          Uma entrada fixa e baixa garante sua vaga na produção:{" "}
          {tiers.length === 3 ? (
            <b className="font-semibold text-[hsl(var(--gold-accent))]">
              {currency.format(tiers[0].amount)},{" "}
              {currency.format(tiers[1].amount)} ou{" "}
              {currency.format(tiers[2].amount)}
            </b>
          ) : (
            <b className="font-semibold text-[hsl(var(--gold-accent))]">
              valor confirmado no orçamento
            </b>
          )}
          , conforme o valor da peça. Só Pix, sem enrolação.
        </>
      ),
    },
    {
      label: "Fase 3",
      title: "Produção artesanal",
      body: (
        <>
          Sua peça é modelada, impressa e pintada à mão, uma a uma. É
          trabalho de bancada, não de prateleira de loja.
        </>
      ),
    },
    {
      label: "Fase 4",
      title: "Restante e envio",
      body: (
        <>
          Peça pronta, você quita o restante —{" "}
          <b className="font-semibold text-[hsl(var(--gold-accent))]">
            Pix ou cartão
          </b>{" "}
          — e ela parte embalada com cuidado para qualquer lugar do Brasil.
        </>
      ),
    },
  ];

  return (
    <section
      id="como-funciona"
      aria-label="Como funciona"
      className="relative scroll-mt-24 border-y border-[hsl(var(--gold-accent)/0.12)] bg-[hsl(0,0%,5%)] px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[hsl(var(--gold-accent))]">
          Como funciona
        </p>
        <h2 className="mt-4 max-w-xl text-3xl font-semibold uppercase leading-tight tracking-[0.035em] text-white sm:text-4xl">
          Do pedido à prateleira em 4 fases
        </h2>
        <p className="mt-5 max-w-2xl text-base leading-7 text-[hsl(0,0%,70%)]">
          Sem continuar pagando no escuro: você entra com um valor fixo,
          acompanha a produção e só paga o restante com a peça pronta.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stages.map((stage) => (
            <article
              key={stage.label}
              className="border border-[hsl(0,0%,14%)] bg-[hsl(0,0%,7%)] px-5 py-6"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[hsl(var(--gold-accent))]">
                {stage.label}
              </p>
              <h3 className="mt-3 text-base font-semibold uppercase leading-snug tracking-[0.05em] text-[hsl(0,0%,92%)]">
                {stage.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-[hsl(0,0%,70%)]">
                {stage.body}
              </p>
            </article>
          ))}
        </div>
        {tiers.length === 3 ? (
          <div
            className="mt-6 border border-[hsl(0,0%,14%)] bg-[hsl(0,0%,7%)]"
            role="table"
            aria-label="Tabela de entrada por faixa de valor da peça"
          >
            {tiers.map((tier, index) => (
              <div
                key={tier.range}
                className={`flex flex-wrap items-center justify-between gap-4 px-5 py-4 ${
                  index < tiers.length - 1
                    ? "border-b border-[hsl(0,0%,12%)]"
                    : ""
                }`}
              >
                <span className="text-sm font-semibold uppercase tracking-[0.06em] text-[hsl(0,0%,92%)]">
                  {tier.range}
                </span>
                <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[hsl(0,0%,52%)]">
                  Entrada via Pix
                </span>
                <span className="text-base font-bold text-[hsl(var(--gold-accent))]">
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
