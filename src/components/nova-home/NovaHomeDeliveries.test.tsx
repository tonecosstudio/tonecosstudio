import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NovaHomeDeliveries } from "./NovaHomeDeliveries";

const sounds = {
  enabled: true,
  toggle: vi.fn(),
  play: vi.fn(),
};

describe("NovaHomeDeliveries", () => {
  beforeEach(() => {
    // Desliga o avanço automático (reduced motion) para o teste ser determinístico.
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

  it("shows the delivery stats, the 11 photo cards and the highlights link", () => {
    render(<NovaHomeDeliveries sounds={sounds} />);
    expect(screen.getByText("150+")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText("BR")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(11);
    expect(
      screen.getByRole("heading", {
        name: "Diorama Wolverine vs Dentes-de-Sabre",
      }),
    ).toBeInTheDocument();
    // O mesmo depoimento aparece no card e no carrossel (2 ocorrências).
    expect(
      screen.getAllByText(/Recebi a peça e gostei muito do trabalho/),
    ).toHaveLength(2);
    expect(
      screen.getByRole("img", { name: /Hulk gigante em escala 1\/4/ }),
    ).toHaveAttribute("src", "/nova-home/ent-hulk.jpg");
    expect(screen.getByText("Morpheus e outros")).toBeInTheDocument();
    const watchLinks = screen.getAllByRole("link", {
      name: "Assistir no destaque",
    });
    expect(watchLinks).toHaveLength(2);
    for (const link of watchLinks) {
      expect(link).toHaveAttribute(
        "href",
        "https://www.instagram.com/stories/highlights/18050955766528330/",
      );
    }
    expect(
      screen.getByRole("link", { name: "Ver o destaque Entregues" }),
    ).toHaveAttribute(
      "href",
      "https://www.instagram.com/stories/highlights/18050955766528330/",
    );
    expect(screen.getByRole("link", { name: /Pedir a minha/ })).toHaveAttribute(
      "href",
      "https://ig.me/m/tonecosstudios",
    );
  });

  it("cycles the five real testimonials without dates", () => {
    render(<NovaHomeDeliveries sounds={sounds} />);
    expect(
      screen.getByRole("heading", { name: "Quem recebeu, recomenda" }),
    ).toBeInTheDocument();
    // O depoimento do ThunderCats aparece no card e no carrossel.
    expect(
      screen.getAllByText(/Ficaram perfeitos e são um dos destaques/),
    ).toHaveLength(2);
    expect(screen.getByText("Jeferson")).toBeInTheDocument();
    expect(screen.getByText("Adegmar")).toBeInTheDocument();
    expect(screen.getByText("Brunna")).toBeInTheDocument();
    expect(screen.getByText("1 / 5")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Próximo depoimento" }));
    expect(screen.getByText("2 / 5")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Ir para o depoimento 3" }),
    );
    expect(screen.getByText("3 / 5")).toBeInTheDocument();
    expect(screen.getByText(/Esse veio 100%/)).toBeInTheDocument();
  });
});
