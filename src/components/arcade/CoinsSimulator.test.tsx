import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CoinsSimulator } from "./CoinsSimulator";

const pricingSettings = {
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
  depositTiersSource: "supabase",
  pixDiscountPercentage: 5,
  monthlyProductionLimit: 20,
  salesOpenDay: 15,
};

const coinsRules = {
  cashbackBasePercent: 5,
  cashbackCollectorPercent: 7,
  cashbackLegendPercent: 8,
  usageCapPercent: 40,
  planBonusPerPiece: 10,
};

const state = vi.hoisted(() => ({ coinsSource: "supabase" }));

vi.mock("@/hooks/usePricingSettings", () => ({
  usePricingSettings: () => ({
    data: pricingSettings,
    isPending: false,
    isError: false,
  }),
}));

vi.mock("@/hooks/useCoinsRules", () => ({
  useCoinsRules: () => ({
    data: { rules: coinsRules, source: state.coinsSource },
    isPending: false,
    isError: false,
  }),
}));

describe("CoinsSimulator", () => {
  it("simulates entry, cashback and cap for the default R$300 order", () => {
    render(<CoinsSimulator />);
    const result = document.getElementById("coins-result");
    expect(result?.textContent).toContain("R$\u00A050,00 de entrada");
    expect(result?.textContent).toContain("R$\u00A0250,00 na finalização");
    expect(result?.textContent).toContain("15 Coins de cashback (5%");
    expect(result?.textContent).toContain("nível SEM NÍVEL");
    expect(result?.textContent).toContain("teto de 120 Coins");
  });

  it("applies the tiered entry and collector cashback for R$1.200 and 6 pieces", () => {
    render(<CoinsSimulator />);
    const value = screen.getByRole("spinbutton", {
      name: "Valor da peça (R$)",
    });
    const pieces = screen.getByRole("spinbutton", {
      name: "Peças já recebidas",
    });
    const result = document.getElementById("coins-result");

    fireEvent.change(value, { target: { value: "1200" } });
    fireEvent.change(pieces, { target: { value: "6" } });

    expect(result?.textContent).toContain("R$\u00A0100,00 de entrada");
    expect(result?.textContent).toContain("R$\u00A01.100,00 na finalização");
    expect(result?.textContent).toContain("84 Coins de cashback (7%");
    expect(result?.textContent).toContain("nível GUARDIÃO");
    expect(result?.textContent).toContain("teto de 480 Coins");
  });

  it("warns when the rules come from the local fallback", () => {
    state.coinsSource = "local-fallback";
    try {
      render(<CoinsSimulator />);
      expect(
        screen.getByText(/Fonte temporária: valores locais/),
      ).toBeInTheDocument();
    } finally {
      state.coinsSource = "supabase";
    }
  });
});
