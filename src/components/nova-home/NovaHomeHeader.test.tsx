import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NovaHomeHeader } from "./NovaHomeHeader";

const play = vi.fn();
const toggle = vi.fn();
const sounds = {
  enabled: true,
  toggle,
  play,
};

describe("NovaHomeHeader", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the concept HUD: logo, section nav, coin counter, audio switch and Pedir a minha", () => {
    render(<NovaHomeHeader sounds={sounds} />);
    expect(
      screen.getByRole("link", { name: /TONART — voltar ao início/ }),
    ).toHaveAttribute("href", "#inicio");
    expect(screen.getByRole("link", { name: "Personagens" })).toHaveAttribute(
      "href",
      "#personagens",
    );
    expect(screen.getByRole("link", { name: "Como funciona" })).toHaveAttribute(
      "href",
      "#como-funciona",
    );
    expect(screen.getByRole("link", { name: "Coleções" })).toHaveAttribute(
      "href",
      "#colecoes",
    );
    expect(screen.getByRole("link", { name: "Entregas" })).toHaveAttribute(
      "href",
      "#entregas",
    );
    expect(
      screen.getByRole("link", { name: "Coins & Níveis" }),
    ).toHaveAttribute("href", "#coins");
    expect(screen.getByRole("link", { name: "Pedir a minha" })).toHaveAttribute(
      "href",
      "https://www.instagram.com/tonecosstudios/",
    );

    const coinbox = screen.getByRole("button", {
      name: /Contador decorativo de moedas/,
    });
    expect(screen.getByText("× 00")).toBeInTheDocument();
    fireEvent.click(coinbox);
    expect(screen.getByText("× 01")).toBeInTheDocument();
    expect(play).toHaveBeenCalledWith("coin");

    const audioSwitch = screen.getByRole("switch", {
      name: /Ativar ou desativar o áudio/,
    });
    expect(audioSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Ligado")).toBeInTheDocument();
    fireEvent.click(audioSwitch);
    expect(toggle).toHaveBeenCalled();

    // O chrome do concept não vaza a navegação interna do catálogo.
    expect(
      screen.queryByText(/Catálogo em organização/),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/A identificar/)).not.toBeInTheDocument();
  });

  it("points section links at /nova-home from the account page", () => {
    render(<NovaHomeHeader sounds={sounds} sectionBase="/nova-home" />);
    expect(screen.getByRole("link", { name: "Personagens" })).toHaveAttribute(
      "href",
      "/nova-home#personagens",
    );
    expect(
      screen.getByRole("link", { name: "Coins & Níveis" }),
    ).toHaveAttribute("href", "/nova-home#coins");
    expect(
      screen.getByRole("link", { name: /TONART — voltar ao início/ }),
    ).toHaveAttribute("href", "/nova-home");
  });
});
