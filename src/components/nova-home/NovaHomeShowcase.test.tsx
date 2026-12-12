import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NovaHomeShowcase } from "./NovaHomeShowcase";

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

const play = vi.fn();
const sounds = {
  enabled: true,
  toggle: vi.fn(),
  play,
};

describe("NovaHomeShowcase", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the 8 showcase models with SSOT prices and pixel portraits", () => {
    render(<NovaHomeShowcase sounds={sounds} />);
    for (const name of [
      "Wolverine",
      "Batman",
      "Superman",
      "Mulher Maravilha",
      "Kratos",
      "Magneto",
      "Professor Xavier",
      "Thanos",
    ]) {
      expect(
        screen.getByRole("button", { name: new RegExp(name) }),
      ).toBeInTheDocument();
      expect(
        screen.getAllByLabelText(`Retrato pixel art de ${name}`).length,
      ).toBeGreaterThan(0);
    }
    expect(screen.getByText("1 / 8")).toBeInTheDocument();
    expect(screen.getByText(/modelos na grade/).textContent).toContain(
      "8 modelos na grade",
    );
  });

  it("filters by universe and keeps the counter on the full roster", () => {
    render(<NovaHomeShowcase sounds={sounds} />);
    fireEvent.click(screen.getByRole("button", { name: "Marvel" }));
    expect(
      screen.getByRole("button", { name: /Wolverine/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Magneto/ })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Batman/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/modelos na grade/).textContent).toContain(
      "4 modelos na grade",
    );
    // Wolverine é o 1º dos 8 modelos — o contador não muda com o filtro.
    expect(screen.getByText("1 / 8")).toBeInTheDocument();
  });

  it("selects Batman with description, stats, price, Pix entry and direct link", () => {
    render(<NovaHomeShowcase sounds={sounds} />);
    fireEvent.click(screen.getByRole("button", { name: /Batman/ }));
    expect(screen.getByRole("heading", { name: "Batman" })).toBeInTheDocument();
    expect(screen.getByText("2 / 8")).toBeInTheDocument();
    expect(
      screen.getByText(/Cavaleiro das Trevas de Gotham/),
    ).toBeInTheDocument();
    expect(screen.getByText("PODER")).toBeInTheDocument();
    expect(screen.getByText("ESPECIAL")).toBeInTheDocument();
    expect(
      screen.getByText(/ilustrativos, só para a brincadeira de fliperama/),
    ).toBeInTheDocument();
    const valueLabel = screen.getByText(
      "Valor de referência (só a peça, sem frete)",
    );
    expect(
      within(valueLabel.parentElement as HTMLElement).getByText(
        /^R\$\s250,00$/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Entrada de R\$\s50,00 via Pix/),
    ).toBeInTheDocument();
    expect(screen.getByText("R$ 50,00 no Pix")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Encomendar no direct/ }),
    ).toHaveAttribute("href", "https://ig.me/m/tonecosstudios");
    expect(play).toHaveBeenCalledWith("jingle");
  });

  it("shows scale and height only for Mulher Maravilha", () => {
    render(<NovaHomeShowcase sounds={sounds} />);
    fireEvent.click(screen.getByRole("button", { name: /Mulher Maravilha/ }));
    expect(screen.getByText("1/8 · 29 cm")).toBeInTheDocument();
    expect(screen.getAllByText(/500,00/)).toHaveLength(2);
    expect(
      screen.getByText(/Entrada de R\$\s50,00 via Pix/),
    ).toBeInTheDocument();
  });

  it("moves with the arrow buttons and wraps around", () => {
    render(<NovaHomeShowcase sounds={sounds} />);
    fireEvent.click(screen.getByRole("button", { name: "Próximo personagem" }));
    expect(screen.getByText("2 / 8")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Personagem anterior" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Personagem anterior" }),
    );
    expect(screen.getByRole("heading", { name: "Thanos" })).toBeInTheDocument();
    expect(screen.getByText("8 / 8")).toBeInTheDocument();
  });

  it("moves with the keyboard arrows", () => {
    render(<NovaHomeShowcase sounds={sounds} />);
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.getByText("2 / 8")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(screen.getByText("1 / 8")).toBeInTheDocument();
  });

  it("picks a character immediately with reduced motion", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    try {
      render(<NovaHomeShowcase sounds={sounds} />);
      fireEvent.click(screen.getByRole("button", { name: "Aleatório" }));
      expect(play).toHaveBeenCalledWith("jingle");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
