import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NovaHome from "./NovaHome";

// SEOHead (react-helmet-async) exige HelmetProvider — o Page é só o
// wrapper de SEO; o layout real vem do MainLayout, fora deste teste.
vi.mock("@/components/layouts/Page", () => ({
  Page: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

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

vi.mock("@/hooks/useCollectionPlans", () => ({
  useCollectionPlans: () => ({
    data: {
      plans: [
        {
          plan: "avulso",
          pieces: 1,
          price: 300,
          pricePerPiece: 300,
          bonusCoins: 0,
        },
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
      ],
      source: "local-fallback",
    },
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

describe("NovaHome page", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the concept sections in order: hero, hub, showcase, universes, how it works, Akatsuki, deliveries, Coins, CTA, terms", () => {
    const { container } = render(<NovaHome />);
    const ids = Array.from(container.querySelectorAll("section[id]")).map(
      (section) => section.id,
    );
    expect(ids).toEqual([
      "inicio",
      "mapa",
      "personagens",
      "universos",
      "como-funciona",
      "colecoes",
      "entregas",
      "coins",
      "informacoes",
    ]);
    expect(
      screen.getByRole("heading", { name: /Sua próxima lenda começa aqui/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Um site, várias fases/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Fase 01")).toBeInTheDocument();
    expect(screen.getByText("Fase 05")).toBeInTheDocument();
    // Marquee duplica os itens (2x) + 1x no rodapé do concept.
    expect(screen.getAllByText(/Feito à mão/)).toHaveLength(3);
    expect(
      screen.getByRole("heading", { name: /Pronto para dar start/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Chamar no Instagram/ }),
    ).toHaveAttribute("href", "https://www.instagram.com/tonecosstudios/");
    expect(screen.getByText("Informações e condições")).toBeInTheDocument();
  });

  it("uses the concept header and footer instead of the global catalog chrome", () => {
    render(<NovaHome />);
    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("link", { name: "Personagens" }),
    ).toHaveAttribute("href", "#personagens");
    expect(
      within(header).getByRole("link", { name: "Coins & Níveis" }),
    ).toHaveAttribute("href", "#coins");
    expect(
      within(header).getByRole("link", { name: "Pedir a minha" }),
    ).toHaveAttribute("href", "https://www.instagram.com/tonecosstudios/");
    const footer = screen.getByRole("contentinfo");
    expect(
      within(footer).getByRole("link", {
        name: /Instagram → @tonecosstudios/,
      }),
    ).toHaveAttribute("href", "https://www.instagram.com/tonecosstudios/");
    expect(
      screen.queryByText(/Catálogo em organização/),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/A identificar/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Atendimento em preparação/),
    ).not.toBeInTheDocument();
  });
});
