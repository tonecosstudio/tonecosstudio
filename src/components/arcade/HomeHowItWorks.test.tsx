import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { HomeHowItWorks } from "./HomeHowItWorks";

const tiers = {
  tier1MaxPrice: 500,
  tier1Amount: 50,
  tier2MaxPrice: 1500,
  tier2Amount: 100,
  tier3Amount: 200,
};

describe("HomeHowItWorks", () => {
  it("shows the four public order steps and links to catalog and contact", () => {
    render(
      <MemoryRouter>
        <HomeHowItWorks />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { name: "Escolha o personagem" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Converse com o estúdio" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Produção artesanal" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Envio para todo o Brasil" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver catálogo" })).toHaveAttribute(
      "href",
      "/catalogo",
    );
    expect(
      screen.getByRole("link", { name: "Falar com o estúdio" }),
    ).toHaveAttribute("href", "/contato");
  });

  it("publishes no price, entry, or Coins copy on the public Home", () => {
    render(
      <MemoryRouter>
        <HomeHowItWorks />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/coins/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/entrada/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/pré-venda/i)).not.toBeInTheDocument();
  });

  it("shows the tiered Pix entry when the tiers are provided", () => {
    render(
      <MemoryRouter>
        <HomeHowItWorks depositTiers={tiers} />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(/entrada é escalonada e só via Pix/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/até R\$ 500,00 — R\$ 50,00/i)).toBeInTheDocument();
    expect(screen.getByText(/acima — R\$ 200,00/)).toBeInTheDocument();
  });
});
