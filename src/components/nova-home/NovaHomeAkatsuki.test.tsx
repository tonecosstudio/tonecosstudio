import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NovaHomeAkatsuki } from "./NovaHomeAkatsuki";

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
  depositTiersSource: "supabase",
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

const sounds = {
  enabled: true,
  toggle: vi.fn(),
  play: vi.fn(),
};

describe("NovaHomeAkatsuki", () => {
  it("shows the four plans with prices, bonuses and concept CTAs", () => {
    render(<NovaHomeAkatsuki sounds={sounds} />);
    expect(
      screen.getByRole("heading", { name: /Coleção Akatsuki/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Avulso")).toBeInTheDocument();
    expect(screen.getByText("Trimestral")).toBeInTheDocument();
    expect(screen.getByText("Semestral ★")).toBeInTheDocument();
    expect(screen.getByText("Completa")).toBeInTheDocument();
    expect(screen.getByText(/^R\$\s300,00$/)).toBeInTheDocument();
    expect(screen.getByText(/750,00/)).toBeInTheDocument();
    expect(screen.getByText(/1\.350,00/)).toBeInTheDocument();
    expect(screen.getByText(/2\.400,00/)).toBeInTheDocument();
    expect(screen.getByText(/250,00 por peça/)).toBeInTheDocument();
    expect(screen.getByText(/200,00 por peça/)).toBeInTheDocument();
    expect(screen.getByText(/Bônus de 30 TONART Coins/)).toBeInTheDocument();
    expect(screen.getByText(/Bônus de 60 TONART Coins/)).toBeInTheDocument();
    expect(screen.getByText(/Bônus de 120 TONART Coins/)).toBeInTheDocument();
    expect(screen.getByText(/Cashback de 5% em Coins/)).toBeInTheDocument();
    expect(
      screen.getByText(/Entrada fixa de R\$\s50,00 via Pix/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pedir avulso" })).toHaveAttribute(
      "href",
      "https://www.instagram.com/tonecosstudios/",
    );
    expect(
      screen.getAllByRole("link", { name: "Entrar na coleção" }),
    ).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: "Fechar a coleção" }),
    ).toHaveAttribute("href", "https://www.instagram.com/tonecosstudios/");
    expect(
      screen.getByText(/Cada escala tem sua própria faixa de preços/),
    ).toBeInTheDocument();
  });
});
