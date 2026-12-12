import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NovaHomeHero } from "./NovaHomeHero";

const play = vi.fn();
const toggle = vi.fn();
const sounds = {
  enabled: true,
  toggle,
  play,
};

describe("NovaHomeHero", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the concept hero: press start, title, stats and CTAs", () => {
    render(<NovaHomeHero sounds={sounds} />);
    expect(screen.getByText(/Press Start — Insert Coin/)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Sua próxima lenda começa aqui/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Estatuetas artesanais sob encomenda"),
    ).toBeInTheDocument();
    expect(screen.getByText("2017")).toBeInTheDocument();
    expect(screen.getByText("502")).toBeInTheDocument();
    expect(screen.getByText("BR")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Começar meu pedido/ }),
    ).toHaveAttribute("href", "https://www.instagram.com/tonecosstudios/");
    expect(screen.getByRole("link", { name: "Ver coleções" })).toHaveAttribute(
      "href",
      "#colecoes",
    );
    expect(
      screen.getByRole("img", { name: /Pixel art de estatueta artesanal/ }),
    ).toHaveAttribute("src", "/nova-home/hero.webp");
  });

  it("does not carry the coin counter or the audio switch anymore — they live in the header", () => {
    render(<NovaHomeHero sounds={sounds} />);
    expect(
      screen.queryByRole("button", { name: /Contador decorativo de moedas/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: /Ativar ou desativar o áudio/ }),
    ).not.toBeInTheDocument();
  });
});
