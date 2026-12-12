import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import PublicSiteApp, {
  isPublicSiteMvpConfigurationSafe,
} from "./PublicSiteApp";

vi.mock("@/components/layouts/ArcadeFrame", () => ({
  ArcadeFrame: ({
    children,
    nav,
    footer,
  }: {
    children: ReactNode;
    nav?: ReactNode;
    footer?: ReactNode;
  }) => (
    <div>
      {nav}
      <div>{children}</div>
      {footer}
    </div>
  ),
}));
vi.mock("@/components/arcade/ArcadeNavView", () => ({
  ArcadeNavView: () => <nav data-testid="global-nav">GLOBAL NAV</nav>,
}));
vi.mock("@/components/arcade/ArcadeFooterView", () => ({
  ArcadeFooterView: () => (
    <footer data-testid="global-footer">GLOBAL FOOTER</footer>
  ),
}));
vi.mock("@/components/ui/tooltip", () => ({
  TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/ui/toaster", () => ({ Toaster: () => null }));
vi.mock("@/components/ui/sonner", () => ({ Toaster: () => null }));
vi.mock("@/services/catalog/catalog-browsing-context", () => ({
  CatalogBrowsingProvider: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
}));
vi.mock("./pages/LandingPage", () => ({
  default: () => <h1>EM CONSTRUÇÃO</h1>,
}));
vi.mock("./pages/NovaHome", () => ({
  default: () => <h1>NOVA HOME</h1>,
}));
vi.mock("./pages/NovaHomeAccount", () => ({
  default: () => <h1>MINHA CONTA</h1>,
}));
vi.mock("./pages/CatalogModelsArcade", () => ({
  default: () => <h1>MODELOS</h1>,
}));
vi.mock("./pages/NotFoundArcade", () => ({
  default: () => <h1>404 Public Site</h1>,
}));

function setPublicSiteFlags() {
  vi.stubEnv("VITE_TONART_PUBLIC_SITE_MVP", "true");
  vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "true");
  vi.stubEnv("VITE_PREVIEW_READ_ONLY", "true");
  vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "false");
  vi.stubEnv("VITE_CATALOG_QUOTES_ENABLED", "false");
  vi.stubEnv("VITE_TONECOS_COINS_ENABLED", "false");
  vi.stubEnv("VITE_TONECOS_SUBSCRIPTIONS_ENABLED", "false");
}

beforeEach(() => {
  setPublicSiteFlags();
  window.history.replaceState({}, "", "/");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  window.history.replaceState({}, "", "/");
});

describe("TONART isolated public main-site entry", () => {
  it("accepts only the explicit read-only public-site build configuration", () => {
    expect(isPublicSiteMvpConfigurationSafe()).toBe(true);
    vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "true");
    expect(isPublicSiteMvpConfigurationSafe()).toBe(false);
    vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "false");
    vi.stubEnv("VITE_PREVIEW_READ_ONLY", "false");
    expect(isPublicSiteMvpConfigurationSafe()).toBe(false);
  });

  it("serves the nova home at the main-site root", async () => {
    render(<PublicSiteApp />);
    expect(
      await screen.findByRole("heading", { name: "NOVA HOME" }),
    ).toBeInTheDocument();
  });

  it("keeps the official construction hero at /landing", async () => {
    window.history.replaceState({}, "", "/landing");
    render(<PublicSiteApp />);
    expect(
      await screen.findByRole("heading", { name: "EM CONSTRUÇÃO" }),
    ).toBeInTheDocument();
  });

  it("redirects the legacy /nova-home address to the main-site root", async () => {
    window.history.replaceState({}, "", "/nova-home");
    render(<PublicSiteApp />);
    expect(
      await screen.findByRole("heading", { name: "NOVA HOME" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("global-nav")).not.toBeInTheDocument();
    expect(screen.queryByTestId("global-footer")).not.toBeInTheDocument();
  });

  it("redirects the legacy catalog hub to the unified models catalog", async () => {
    window.history.replaceState({}, "", "/catalogo");
    render(<PublicSiteApp />);
    expect(
      await screen.findByRole("heading", { name: "MODELOS" }),
    ).toBeInTheDocument();
  });

  it("does not expose commercial login routes in the public site app", async () => {
    window.history.replaceState({}, "", "/login");
    render(<PublicSiteApp />);
    expect(
      await screen.findByRole("heading", { name: "404 Public Site" }),
    ).toBeInTheDocument();
  });

  it("keeps the global catalog nav and footer after the catalog hub redirect", async () => {
    window.history.replaceState({}, "", "/catalogo");
    render(<PublicSiteApp />);
    expect(
      await screen.findByRole("heading", { name: "MODELOS" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("global-nav")).toBeInTheDocument();
    expect(screen.getByTestId("global-footer")).toBeInTheDocument();
  });

  it("serves the nova home at the root without the global catalog nav and footer", async () => {
    render(<PublicSiteApp />);
    expect(
      await screen.findByRole("heading", { name: "NOVA HOME" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("global-nav")).not.toBeInTheDocument();
    expect(screen.queryByTestId("global-footer")).not.toBeInTheDocument();
  });

  it("serves the nova home account at /minha-conta without the global catalog nav and footer", async () => {
    window.history.replaceState({}, "", "/minha-conta");
    render(<PublicSiteApp />);
    expect(
      await screen.findByRole("heading", { name: "MINHA CONTA" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("global-nav")).not.toBeInTheDocument();
    expect(screen.queryByTestId("global-footer")).not.toBeInTheDocument();
  });

  it("redirects the legacy account address to /minha-conta", async () => {
    window.history.replaceState({}, "", "/nova-home/minha-conta");
    render(<PublicSiteApp />);
    expect(
      await screen.findByRole("heading", { name: "MINHA CONTA" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("global-nav")).not.toBeInTheDocument();
    expect(screen.queryByTestId("global-footer")).not.toBeInTheDocument();
  });
});
