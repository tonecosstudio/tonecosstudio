import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LandingHowItWorks } from "./LandingHowItWorks";

const tiers = {
  tier1MaxPrice: 500,
  tier1Amount: 50,
  tier2MaxPrice: 1500,
  tier2Amount: 100,
  tier3Amount: 200,
};

describe("LandingHowItWorks", () => {
  it("shows the four phases and the tiered entry table", () => {
    render(<LandingHowItWorks depositTiers={tiers} />);
    for (const phase of ["Fase 1", "Fase 2", "Fase 3", "Fase 4"]) {
      expect(screen.getByText(phase)).toBeInTheDocument();
    }
    expect(
      screen.getByRole("heading", { name: "Do pedido à prateleira em 4 fases" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Escolha o personagem")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Entrada via Pix" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Produção artesanal")).toBeInTheDocument();
    expect(screen.getByText("Restante e envio")).toBeInTheDocument();
    expect(
      screen.getByText(/R\$ 50,00, R\$ 100,00 ou R\$ 200,00/),
    ).toBeInTheDocument();
    const table = screen.getByRole("table", {
      name: /Tabela de entrada por faixa/,
    });
    expect(within(table).getByText("Peças até R$ 500,00")).toBeInTheDocument();
    expect(
      within(table).getByText("Peças de R$ 501,00 a R$ 1.500,00"),
    ).toBeInTheDocument();
    expect(
      within(table).getByText("Peças acima de R$ 1.500,00"),
    ).toBeInTheDocument();
    expect(within(table).getByText("R$ 50,00")).toBeInTheDocument();
    expect(within(table).getByText("R$ 100,00")).toBeInTheDocument();
    expect(within(table).getByText("R$ 200,00")).toBeInTheDocument();
  });

  it("stays generic without the tiers and hides the table", () => {
    render(<LandingHowItWorks />);
    expect(
      screen.getByText(/valor confirmado no orçamento/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("table", { name: /Tabela de entrada/ }),
    ).not.toBeInTheDocument();
  });
});
