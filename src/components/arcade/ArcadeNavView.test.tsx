import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter } from "react-router-dom";

vi.mock("@/components/arcade/CoinCounter", () => ({
  CoinCounter: () => null,
}));
const signup = vi.hoisted(() => ({
  status: "disabled" as "checking" | "enabled" | "disabled",
}));
beforeEach(() => {
  signup.status = "disabled";
  vi.stubEnv("VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE", "false");
  vi.stubEnv("VITE_TONART_COINS_PUBLICLY_VISIBLE", "false");
});

import { ArcadeNavView } from "./ArcadeNavView";

function renderNavigation(startPath: string, destination: string) {
  return render(
    <MemoryRouter initialEntries={[startPath]}>
      <ArcadeNavView signupEnabled={signup.status === "enabled"} />
      <Link to={destination}>Navegar fora do menu</Link>
    </MemoryRouter>,
  );
}

describe("TONART shared public/mobile navigation", () => {
  it("shows the Tonecos signature below the TONART wordmark", () => {
    renderNavigation("/", "/universo");
    expect(
      screen.getByRole("link", { name: "TONART by Tonecos" }),
    ).toBeInTheDocument();
  });
  it("links directly to both catalog sections in desktop and mobile navigation", () => {
    renderNavigation("/catalogo/antigos", "/universo");

    expect(
      screen.queryByRole("link", { name: "CATÁLOGOS" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Catálogo" })).toHaveAttribute(
      "href",
      "/catalogo/antigos",
    );
    expect(screen.getByRole("link", { name: "Catálogo" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "Catálogo em organização" }),
    ).toHaveAttribute("href", "/catalogo/em-revisao");
    expect(
      screen.getByRole("link", { name: "Catálogo em organização" }),
    ).not.toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(screen.getAllByRole("link", { name: "Catálogo" })).toHaveLength(2);
    expect(
      screen.getAllByRole("link", { name: "Catálogo em organização" }),
    ).toHaveLength(2);
    fireEvent.click(
      screen.getAllByRole("link", { name: "Catálogo em organização" })[1],
    );
    expect(screen.getByRole("button", { name: "Abrir menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("keeps mobile navigation links stacked instead of inline", () => {
    renderNavigation("/catalogo/em-revisao", "/universo");
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    const mobileMenu = document.getElementById("tonart-mobile-navigation");
    expect(mobileMenu).not.toBeNull();
    const links = [...(mobileMenu?.querySelectorAll("a") ?? [])];
    expect(links).toHaveLength(6);
    expect(
      links.some(
        (link) => link.getAttribute("href") === "/catalogo/a-identificar",
      ),
    ).toBe(true);
    for (const link of links) {
      expect(link.classList.contains("flex")).toBe(true);
      expect(link.classList.contains("inline-flex")).toBe(false);
    }
  });

  it.each(["checking", "disabled"] as const)(
    "hides registration while Auth status is %s",
    (status) => {
      signup.status = status;
      renderNavigation("/", "/universo");
      expect(
        screen.queryByRole("link", { name: "CRIAR CONTA" }),
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
      expect(
        screen.queryByRole("link", { name: "CRIAR CONTA" }),
      ).not.toBeInTheDocument();
    },
  );

  it("shows registration only after account launch and canonical Auth both enable it", () => {
    signup.status = "enabled";
    vi.stubEnv("VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE", "true");
    renderNavigation("/", "/universo");
    expect(screen.getByRole("link", { name: "CRIAR CONTA" })).toHaveAttribute(
      "href",
      "/login?mode=signup",
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(screen.getAllByRole("link", { name: "CRIAR CONTA" })).toHaveLength(
      2,
    );
  });
  it("hides public account access even when a customer session exists before account launch", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <ArcadeNavView visibleUser isAdmin={false} />
      </MemoryRouter>,
    );
    expect(
      screen.queryByRole("link", { name: "CONTA" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Abrir notificações" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "ENTRAR" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "CRIAR CONTA" }),
    ).not.toBeInTheDocument();
  });

  it("closes the expanded menu after a route change outside the menu", async () => {
    renderNavigation("/", "/universo");
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(screen.getByRole("button", { name: "Fechar menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    fireEvent.click(screen.getByRole("link", { name: "Navegar fora do menu" }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Abrir menu" }),
      ).toHaveAttribute("aria-expanded", "false");
    });
  });

  it("closes the expanded menu when filters change on the same route", async () => {
    renderNavigation("/modelos", "/modelos?q=escultura");
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(screen.getByRole("button", { name: "Fechar menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    fireEvent.click(screen.getByRole("link", { name: "Navegar fora do menu" }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Abrir menu" }),
      ).toHaveAttribute("aria-expanded", "false");
    });
  });

  it("connects the menu trigger to the mobile links and restores focus on Escape", async () => {
    renderNavigation("/modelos", "/universo");
    const trigger = screen.getByRole("button", { name: "Abrir menu" });
    expect(trigger).toHaveAttribute(
      "aria-controls",
      "tonart-mobile-navigation",
    );

    fireEvent.click(trigger);
    expect(screen.getByRole("button", { name: "Fechar menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(trigger).toHaveAttribute("aria-expanded", "false"),
    );
    expect(trigger).toHaveFocus();
  });
});
