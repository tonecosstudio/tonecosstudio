import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter } from "react-router-dom";
import { CatalogBrowsingProvider } from "@/services/catalog/catalog-browsing-context";
import TonecosCommercialNav from "./TonecosCommercialNav";

beforeEach(() => {
  vi.stubEnv("VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE", "false");
  vi.stubEnv("VITE_TONART_COINS_PUBLICLY_VISIBLE", "false");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("TONART responsive commercial navigation", () => {
  function show() {
    return render(
      <MemoryRouter>
        <CatalogBrowsingProvider>
          <TonecosCommercialNav />
          <Link to="/externo">Navegação externa</Link>
        </CatalogBrowsingProvider>
      </MemoryRouter>,
    );
  }

  it("keeps a single link collection hidden on narrow screens until requested", () => {
    show();
    const toggle = screen.getByRole("button", { name: "Abrir menu" });
    const links = document.getElementById("tonart-commercial-nav-links");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute(
      "aria-controls",
      "tonart-commercial-nav-links",
    );
    expect(links).toHaveClass("hidden", "lg:flex", "w-full", "lg:w-auto");
    expect(
      screen.getAllByRole("link", { name: "Modelos", hidden: true }),
    ).toHaveLength(1);
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Fechar menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(links).toHaveClass("flex", "w-full");
    expect(links).not.toHaveClass("hidden");
    fireEvent.click(screen.getByRole("link", { name: "Modelos" }));
    expect(screen.getByRole("button", { name: "Abrir menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(links).toHaveClass("hidden");
  });

  it("hides customer account and Coins navigation while keeping public contact and quotes", () => {
    show();
    const nav = document.getElementById("tonart-commercial-nav-links");
    const labels = [...(nav?.querySelectorAll("a") ?? [])].map((link) =>
      link.textContent?.trim(),
    );
    expect(labels).toContain("Solicitar orçamento");
    expect(labels).toContain("Contato");
    expect(labels).not.toContain("Minha conta");
    expect(labels).not.toContain("Meus orçamentos");
    expect(labels).not.toContain("Minhas moedas");
  });

  it("restores account navigation only when the account launch flag is enabled", () => {
    vi.stubEnv("VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE", "true");
    show();
    const nav = document.getElementById("tonart-commercial-nav-links");
    const labels = [...(nav?.querySelectorAll("a") ?? [])].map((link) =>
      link.textContent?.trim(),
    );
    expect(labels).toContain("Minha conta");
    expect(labels).toContain("Meus orçamentos");
  });

  it("closes the mobile menu when navigation happens outside its own links", () => {
    show();

    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(screen.getByRole("button", { name: "Fechar menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    fireEvent.click(screen.getByRole("link", { name: "Navegação externa" }));

    expect(screen.getByRole("button", { name: "Abrir menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(document.getElementById("tonart-commercial-nav-links")).toHaveClass(
      "hidden",
    );
  });
});
