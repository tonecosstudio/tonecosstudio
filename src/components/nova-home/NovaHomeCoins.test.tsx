import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NovaHomeCoins } from "./NovaHomeCoins";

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

const coinsRules = {
  cashbackBasePercent: 5,
  cashbackCollectorPercent: 7,
  cashbackLegendPercent: 8,
  usageCapPercent: 40,
  planBonusPerPiece: 10,
};

vi.mock("@/hooks/usePricingSettings", () => ({
  usePricingSettings: () => ({
    data: tieredSettings,
    isPending: false,
    isError: false,
  }),
}));

vi.mock("@/hooks/useCoinsRules", () => ({
  useCoinsRules: () => ({
    data: { rules: coinsRules, source: "supabase" },
    isPending: false,
    isError: false,
  }),
}));

const sounds = {
  enabled: true,
  toggle: vi.fn(),
  play: vi.fn(),
};

describe("NovaHomeCoins", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the three rules and a visible simulator with defaults", () => {
    render(<NovaHomeCoins sounds={sounds} />);
    expect(screen.getByText("Ganhe com cashback")).toBeInTheDocument();
    expect(screen.getByText("Ganhe com as coleções")).toBeInTheDocument();
    expect(screen.getByText("Use até 40% da peça")).toBeInTheDocument();
    expect(screen.getByLabelText(/Valor da peça/)).toHaveValue(300);
    expect(
      screen.getByRole("button", { name: /R\$\s300,00/ }),
    ).toBeInTheDocument();
    const slider = screen.getByLabelText(/Peças já recebidas/);
    expect(slider).toHaveValue("0");
    // R$ 300 → entrada R$ 50, restante R$ 250, cashback 5% = 15 Coins, teto 120.
    expect(screen.getByText("R$ 50,00")).toBeInTheDocument();
    const restanteRow = screen
      .getByText("Restante antes do envio")
      .closest("div") as HTMLElement;
    expect(within(restanteRow).getByText("R$ 250,00")).toBeInTheDocument();
    expect(screen.getByText("15 Coins")).toBeInTheDocument();
    expect(screen.getByText("120 Coins")).toBeInTheDocument();
    const levelRow = screen
      .getByText("Seu nível")
      .closest("div") as HTMLElement;
    // 0 peças recebidas = sem nível ainda (regra do serviço de Coins).
    expect(within(levelRow).getByText("SEM NÍVEL")).toBeInTheDocument();
    expect(screen.getByText("Níveis de colecionador")).toBeInTheDocument();
    expect(screen.getByText("LV 6")).toBeInTheDocument();
  });

  it("raises the cashback and level with the pieces received", () => {
    render(<NovaHomeCoins sounds={sounds} />);
    fireEvent.change(screen.getByLabelText(/Peças já recebidas/), {
      target: { value: "3" },
    });
    // 7% de R$ 300 = 21 Coins; nível Colecionador.
    expect(screen.getByText("21 Coins")).toBeInTheDocument();
    expect(screen.getByText(/7% do valor da peça/)).toBeInTheDocument();
    const levelRow = screen
      .getByText("Seu nível")
      .closest("div") as HTMLElement;
    expect(within(levelRow).getByText("COLECIONADOR")).toBeInTheDocument();
  });

  it("changes the entry with the price presets", () => {
    render(<NovaHomeCoins sounds={sounds} />);
    fireEvent.click(screen.getByRole("button", { name: /R\$\s1\.500,00/ }));
    // R$ 1.500 → entrada R$ 100, restante R$ 1.400.
    expect(screen.getByText("R$ 100,00")).toBeInTheDocument();
    expect(screen.getByText("R$ 1.400,00")).toBeInTheDocument();
  });
});
