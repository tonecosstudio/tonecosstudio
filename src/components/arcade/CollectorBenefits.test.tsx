import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { CollectorBenefits } from "./CollectorBenefits";

const tieredSettings = {
  defaultPriceFull: 500,
  defaultPricePix: 475,
  defaultDepositAmount: 50,
  depositTiers: {
    tier1MaxPrice: 500,
    tier1Amount: 50,
    tier2MaxPrice: 1500,
    tier2Amount: 100,
    tier3Amount: 200,
  },
  pixDiscountPercentage: 5,
  monthlyProductionLimit: 20,
  salesOpenDay: 15,
};

vi.mock("@/hooks/usePricingSettings", () => ({
  usePricingSettings: () => ({
    data: tieredSettings,
    isPending: false,
    isError: false,
  }),
}));

vi.mock("./CoinsSimulator", () => ({
  CoinsSimulator: () => null,
}));

describe("CollectorBenefits", () => {
  it("shows the tiered entry and recalculates the balance for R$300", () => {
    render(
      <MemoryRouter>
        <CollectorBenefits coinsAvailable={false} />
      </MemoryRouter>,
    );
    expect(
      screen.getByText(
        /o pagamento do plano compra as peças; o principal não vira saldo/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Orçamentos, entrada de pré-venda, parcelas e frete não aceitam Coins/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Até R\$ 500,00 — R\$ 50,00/)).toBeInTheDocument();
    expect(
      screen.getByText(/Acima de R\$ 1.500,00 — R\$ 200,00/),
    ).toBeInTheDocument();
    const total = screen.getByRole("spinbutton", {
      name: "Valor da peça (R$)",
    });
    const result = document.getElementById("preorder-result");
    expect(result?.textContent).toContain("250,00 na finalização.");

    fireEvent.change(total, { target: { value: "500" } });

    expect(result?.textContent).toContain("450,00 na finalização.");
  });

  it("applies the second entry tier above R$500", () => {
    render(
      <MemoryRouter>
        <CollectorBenefits coinsAvailable={false} />
      </MemoryRouter>,
    );
    const total = screen.getByRole("spinbutton", {
      name: "Valor da peça (R$)",
    });
    const result = document.getElementById("preorder-result");

    fireEvent.change(total, { target: { value: "1200" } });

    expect(result?.textContent).toContain("R$\u00A0100,00 de entrada");
    expect(result?.textContent).toContain("1.100,00 na finalização.");
  });
});
