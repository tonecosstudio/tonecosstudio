import { PaintPiece } from "./PaintPiece";
import type { DepositTiers } from "@/services/pricing/pricing-settings-service";

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

export function JourneySection({
  depositTiers: tiers,
}: {
  depositTiers?: DepositTiers;
}) {
  const steps = [
    {
      title: "Escolha",
      text: "Encontre o modelo no catálogo ou conte qual personagem você quer. O orçamento sai com escala, acabamento e prazo.",
    },
    {
      title: "Reserve",
      text: tiers
        ? `Entrada fixa no Pix: ${money.format(tiers.tier1Amount)} em peças até ${money.format(tiers.tier1MaxPrice)}, ${money.format(tiers.tier2Amount)} até ${money.format(tiers.tier2MaxPrice)} e ${money.format(tiers.tier3Amount)} acima disso.`
        : "Uma entrada fixa no Pix, confirmada no orçamento, garante sua vaga na produção.",
    },
    {
      title: "Produzimos",
      text: "A peça é impressa e recebe pintura à mão, uma a uma, na nossa bancada.",
    },
    {
      title: "Receba",
      text: "Você paga o restante só com a peça pronta, no Pix ou cartão. Ela segue embalada para qualquer lugar do Brasil.",
    },
  ];
  return (
    <section
      id="como-funciona"
      className="hr-section hr-white"
      aria-labelledby="hr-journey"
    >
      <div className="hr-wrap hr-studio">
        <PaintPiece />
        <div>
          <h2 id="hr-journey">Toda peça é pintada à mão. Tente pintar esta</h2>
          <p className="hr-lead">
            Ela sai da impressora assim, cinza. O que dá vida é o pincel, e
            isso ninguém aqui faz em série.
          </p>
          <ol className="hr-steps">
            {steps.map((step) => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
