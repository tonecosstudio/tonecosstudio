import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NovaHomeTerms } from "./NovaHomeTerms";

const pricing = {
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

const coins = {
  rules: {
    cashbackBasePercent: 5,
    cashbackCollectorPercent: 7,
    cashbackLegendPercent: 8,
    usageCapPercent: 40,
    planBonusPerPiece: 10,
  },
  source: "supabase",
} as const;

describe("NovaHomeTerms", () => {
  it("lists the conditions with the tiered entry and the 7-day rule", () => {
    render(<NovaHomeTerms pricing={pricing} coins={coins} />);
    expect(screen.getByText("Informações e condições")).toBeInTheDocument();
    expect(screen.getByText(/somente via Pix/)).toBeInTheDocument();
    expect(screen.getByText(/única entrada do pedido/)).toBeInTheDocument();
    expect(screen.getByText(/R\$ 50,00 até R\$ 500,00/)).toBeInTheDocument();
    expect(
      screen.getByText(/R\$ 100,00 de R\$ 501,00 a R\$ 1\.500,00/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/R\$ 200,00 acima de R\$ 1\.500,00/),
    ).toBeInTheDocument();
    expect(screen.getByText(/quitado em até 7 dias/)).toBeInTheDocument();
    expect(
      screen.getByText(
        /desistir do pedido, o valor pago de entrada é convertido em TONART Coins/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/O uso é limitado a 40%/)).toBeInTheDocument();
    expect(screen.getByText(/1 Coin = R\$ 1 de desconto/)).toBeInTheDocument();
    expect(
      screen.getByText(/Peças recebidas antes do lançamento do sistema/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Produção:/)).toBeInTheDocument();
  });

  it("shows an updating message without the rules", () => {
    render(<NovaHomeTerms />);
    expect(screen.getByText(/Condições em atualização/)).toBeInTheDocument();
    expect(screen.queryByText(/7 dias/)).not.toBeInTheDocument();
  });
});
