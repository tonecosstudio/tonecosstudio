import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NovaHomeCoins } from "./NovaHomeCoins";

const coinsRules = {
  cashbackBasePercent: 5,
  cashbackCollectorPercent: 7,
  cashbackLegendPercent: 8,
  usageCapPercent: 40,
  planBonusPerPiece: 10,
};

// Sem Supabase, a leitura de preços falha: o hook fica em erro e a página
// usa as faixas do fallback local (R$ 50 até R$ 500, R$ 100 até R$ 1.500,
// R$ 200 acima) em vez de esconder o simulador.
vi.mock("@/hooks/usePricingSettings", () => ({
  usePricingSettings: () => ({
    data: undefined,
    isPending: false,
    isError: true,
  }),
}));

vi.mock("@/hooks/useCoinsRules", () => ({
  useCoinsRules: () => ({
    data: { rules: coinsRules, source: "local-fallback" },
    isPending: false,
    isError: false,
  }),
}));

const sounds = {
  enabled: true,
  toggle: vi.fn(),
  play: vi.fn(),
};

describe("NovaHomeCoins sem Supabase (fallback local)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the simulator with the local fallback deposit tiers", () => {
    render(<NovaHomeCoins sounds={sounds} />);
    expect(screen.getByLabelText(/Valor da peça/)).toHaveValue(300);
    // R$ 300 → entrada R$ 50 (faixa 1 do fallback), restante R$ 250.
    expect(screen.getByText("R$ 50,00")).toBeInTheDocument();
    const restanteRow = screen
      .getByText("Restante antes do envio")
      .closest("div") as HTMLElement;
    expect(within(restanteRow).getByText("R$ 250,00")).toBeInTheDocument();
    expect(screen.getByText(/Fonte temporária/)).toBeInTheDocument();
  });

  it("uses the fallback tier 2 for R$ 1.500", () => {
    render(<NovaHomeCoins sounds={sounds} />);
    fireEvent.click(screen.getByRole("button", { name: /R\$\s1\.500,00/ }));
    // R$ 1.500 → entrada R$ 100, restante R$ 1.400.
    expect(screen.getByText("R$ 100,00")).toBeInTheDocument();
    expect(screen.getByText("R$ 1.400,00")).toBeInTheDocument();
  });
});
