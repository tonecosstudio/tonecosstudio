import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

const mirrorPlans = [
  { plan: "avulso", pieces: 1, price: 300, pricePerPiece: 300, bonusCoins: 0 },
  {
    plan: "trimestral",
    pieces: 3,
    price: 750,
    pricePerPiece: 250,
    bonusCoins: 30,
  },
  {
    plan: "semestral",
    pieces: 6,
    price: 1350,
    pricePerPiece: 225,
    bonusCoins: 60,
  },
  {
    plan: "completa",
    pieces: 12,
    price: 2400,
    pricePerPiece: 200,
    bonusCoins: 120,
  },
] as const;

const plansQueryState = vi.hoisted(() => ({
  current: {
    data: undefined as unknown,
    isPending: false,
    isError: false,
  },
}));

vi.mock("@/hooks/useCollectionPlans", () => ({
  useCollectionPlans: () => plansQueryState.current,
}));

const sounds = {
  enabled: true,
  toggle: vi.fn(),
  play: vi.fn(),
};

describe("NovaHomeAkatsuki", () => {
  beforeEach(() => {
    plansQueryState.current = {
      data: { plans: mirrorPlans, source: "local-fallback" },
      isPending: false,
      isError: false,
    };
  });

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

  it("shows the bank-governed prices when the plans service resolves from supabase", () => {
    plansQueryState.current = {
      data: {
        plans: [
          {
            plan: "avulso",
            pieces: 1,
            price: 320,
            pricePerPiece: 320,
            bonusCoins: 0,
          },
          ...mirrorPlans.slice(1),
        ],
        source: "supabase",
      },
      isPending: false,
      isError: false,
    };
    render(<NovaHomeAkatsuki sounds={sounds} />);
    expect(screen.getByText(/^R\$\s320,00$/)).toBeInTheDocument();
    expect(screen.queryByText(/^R\$\s300,00$/)).not.toBeInTheDocument();
  });

  it("publishes no price when the plans read fails closed", () => {
    plansQueryState.current = {
      data: undefined,
      isPending: false,
      isError: true,
    };
    render(<NovaHomeAkatsuki sounds={sounds} />);
    expect(
      screen.getByText(/valores da coleção estão indisponíveis/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^R\$\s300,00$/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Pedir avulso" }),
    ).not.toBeInTheDocument();
  });
});
