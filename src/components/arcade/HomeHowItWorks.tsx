import { Link } from "react-router-dom";
import { Hammer, MessagesSquare, Search, Truck } from "lucide-react";
import {
  ArcadeCard,
  ArcadeSectionTitle,
} from "@/components/arcade/ArcadeLayout";
import { PUBLIC_ROUTES } from "@/config/routes";
import type { DepositTiers } from "@/services/pricing/pricing-settings-service";

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

/**
 * Como funciona — seção da Nova Home.
 *
 * Descreve o fluxo do pedido em 4 fases. Sem as faixas, o passo 2 é
 * genérico (valor e prazo confirmados no orçamento). Com as faixas
 * (`depositTiers`, vindas do serviço de preços — banco primeiro,
 * fallback local com aviso), o passo 2 mostra a entrada escalonada
 * R$ 50/100/200, só via Pix.
 */
const STEPS = [
  {
    number: "01",
    icon: Search,
    title: "Escolha o personagem",
    description:
      "Explore o universo e os modelos do acervo e escolha o personagem da sua próxima peça.",
  },
  {
    number: "03",
    icon: Hammer,
    title: "Produção artesanal",
    description: "Sua peça é produzida à mão pelo estúdio.",
  },
  {
    number: "04",
    icon: Truck,
    title: "Envio para todo o Brasil",
    description: "Enviamos para todo o Brasil.",
  },
] as const;

export function HomeHowItWorks({
  depositTiers,
}: {
  depositTiers?: DepositTiers;
}) {
  const steps = [
    STEPS[0],
    {
      number: "02",
      icon: MessagesSquare,
      title: "Converse com o estúdio",
      description: depositTiers
        ? `Fale com a TONART sobre tamanho, acabamento e detalhes. A entrada é escalonada e só via Pix: até ${currency.format(depositTiers.tier1MaxPrice)} — ${currency.format(depositTiers.tier1Amount)}; até ${currency.format(depositTiers.tier2MaxPrice)} — ${currency.format(depositTiers.tier2Amount)}; acima — ${currency.format(depositTiers.tier3Amount)}. Valor e prazo são confirmados no orçamento.`
        : "Fale com a TONART sobre tamanho, acabamento e detalhes. Valor e prazo são confirmados no orçamento.",
    },
    STEPS[1],
    STEPS[2],
  ];

  return (
    <section
      id="como-funciona"
      aria-label="Como funciona"
      className="border-t border-[hsl(var(--gold-accent)/0.12)] px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <ArcadeSectionTitle>COMO FUNCIONA</ArcadeSectionTitle>
        <p className="mx-auto -mt-4 mb-10 max-w-xl text-center text-sm leading-7 text-[hsl(0,0%,70%)]">
          Do personagem à prateleira: um pedido sob encomenda, feito à mão.
        </p>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <li key={step.number}>
                <ArcadeCard className="h-full px-5 py-6">
                  <p
                    className="text-[10px] text-[hsl(var(--gold-accent))] tracking-[0.3em]"
                    style={{ fontFamily: "'Press Start 2P', monospace" }}
                  >
                    {step.number}
                  </p>
                  <Icon
                    size={24}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="mt-5 text-[hsl(var(--gold-accent))]"
                  />
                  <h3
                    className="mt-4 text-2xl font-black uppercase leading-none tracking-wide text-white"
                    style={{ fontFamily: "'Bebas Neue', Impact, sans-serif" }}
                  >
                    {step.title}
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-[hsl(0,0%,70%)]">
                    {step.description}
                  </p>
                </ArcadeCard>
              </li>
            );
          })}
        </ol>
        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-6">
          <Link
            to={PUBLIC_ROUTES.catalogHub}
            className={`inline-flex min-h-12 w-full max-w-[20rem] items-center justify-center gap-2 bg-[hsl(var(--gold-accent))] px-6 text-xs font-semibold uppercase tracking-wider text-black hover:brightness-110 sm:w-auto ${focus}`}
          >
            Ver catálogo
          </Link>
          <Link
            to={PUBLIC_ROUTES.contact}
            className={`inline-flex min-h-12 w-full max-w-[20rem] items-center justify-center gap-2 border border-[hsl(var(--gold-accent)/0.4)] px-6 text-xs font-semibold uppercase tracking-wider text-[hsl(var(--gold-accent))] hover:bg-[hsl(var(--gold-accent)/0.1)] sm:w-auto ${focus}`}
          >
            Falar com o estúdio
          </Link>
        </div>
      </div>
    </section>
  );
}
