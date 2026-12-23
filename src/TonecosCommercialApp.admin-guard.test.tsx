import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Routes, useLocation } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  pathname: "/admin/orcamentos",
  getUser: vi.fn(),
  hasAdminAccess: vi.fn(),
}));

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="current-location">
      {location.pathname + location.search}
    </output>
  );
}

vi.mock("@/CatalogMvpShell", () => ({
  CatalogMvpShell: ({ extraRoutes }: { extraRoutes: ReactNode }) => (
    <HelmetProvider>
      <MemoryRouter initialEntries={[mocks.pathname]}>
        <LocationProbe />
        <Routes>{extraRoutes}</Routes>
      </MemoryRouter>
    </HelmetProvider>
  ),
}));

vi.mock("@/pages/commercial/TonecosCommercialNav", () => ({
  default: () => null,
}));

vi.mock("@/pages/home-rank/RankAccountPage", () => ({
  default: () => <p>Conta do cliente</p>,
}));

vi.mock("@/pages/home-rank/RankRecoveryPage", () => ({
  default: () => <p>Nova senha</p>,
}));

vi.mock("@/pages/commercial/TonecosAdminQuotesPage", () => ({
  default: () => <p>Área protegida de orçamentos</p>,
}));

vi.mock("@/pages/home-rank/RankAdminGate", () => ({
  default: ({ status }: { status: string }) => (
    <p>
      {status === "denied"
        ? "Sua conta não possui autorização administrativa ativa."
        : status}
    </p>
  ),
}));

vi.mock("@/pages/home-rank/AdminDeskPage", () => ({
  default: () => <p>Painel novo da loja</p>,
}));

vi.mock("@/pages/home-rank/RankAccessPage", () => ({
  default: () => <p>Acesso da nova identidade</p>,
}));

vi.mock("@/services/customer/tonecos-account-service", () => ({
  getTonecosCurrentUser: mocks.getUser,
  isTonecosLocalPreviewEnabled: () => false,
}));

vi.mock("@/services/auth/tonecos-admin-access", () => ({
  hasTonecosAdminAccess: mocks.hasAdminAccess,
}));

beforeEach(() => {
  mocks.pathname = "/admin/orcamentos";
  mocks.getUser.mockReset();
  mocks.hasAdminAccess.mockReset();
  vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "true");
  vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "false");
  vi.stubEnv("VITE_PREVIEW_READ_ONLY", "false");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function renderCommercialAdminRoute() {
  const { default: TonecosCommercialApp } =
    await import("@/TonecosCommercialApp");
  await act(async () => {
    render(<TonecosCommercialApp />);
  });
}

describe("commercial admin route authorization", () => {
  it.each([
    ["true", "/minha-conta/pedidos", "Conta do cliente"],
    ["false", "/login", "Acesso da nova identidade"],
    ["false", "/recuperar-senha", "Nova senha"],
  ])("com contas abertas = %s, %s mostra %s", async (open, path, text) => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE", open);
    mocks.pathname = path;
    await renderCommercialAdminRoute();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(mocks.hasAdminAccess).not.toHaveBeenCalled();
  });

  it.each(["/minha-conta", "/minhas-pecas", "/assinar"])(
    "com as contas fechadas, %s volta à home",
    async (path) => {
      vi.stubEnv("DEV", false);
      vi.stubEnv("VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE", "false");
      mocks.pathname = path;
      await renderCommercialAdminRoute();
      await waitFor(() =>
        expect(screen.getByTestId("current-location")).toHaveTextContent(
          /^\/$/,
        ),
      );
    },
  );

  it("redirects guests to login with the original admin destination and never checks admin grants", async () => {
    mocks.getUser.mockResolvedValue(null);
    mocks.pathname =
      "/admin/orcamentos?quote=11111111-1111-4111-8111-111111111111";
    await renderCommercialAdminRoute();

    await waitFor(() =>
      expect(screen.getByTestId("current-location")).toHaveTextContent(
        "/login?depois=%2Fadmin%2Forcamentos%3Fquote%3D11111111-1111-4111-8111-111111111111",
      ),
    );
    expect(
      await screen.findByText("Acesso da nova identidade"),
    ).toBeInTheDocument();
    expect(mocks.hasAdminAccess).not.toHaveBeenCalled();
    expect(
      screen.queryByText("Área protegida de orçamentos"),
    ).not.toBeInTheDocument();
  });

  it("blocks signed-in customers without administrative grants", async () => {
    mocks.getUser.mockResolvedValue({ id: "customer-1" });
    mocks.hasAdminAccess.mockResolvedValue(false);
    await renderCommercialAdminRoute();

    expect(
      await screen.findByText(
        "Sua conta não possui autorização administrativa ativa.",
      ),
    ).toBeInTheDocument();
    expect(mocks.hasAdminAccess).toHaveBeenCalledOnce();
    expect(screen.getByTestId("current-location")).toHaveTextContent(
      "/admin/orcamentos",
    );
    expect(
      screen.queryByText("Área protegida de orçamentos"),
    ).not.toBeInTheDocument();
  });

  it("fails closed if the admin authority cannot be checked", async () => {
    mocks.getUser.mockResolvedValue({ id: "customer-1" });
    mocks.hasAdminAccess.mockRejectedValue(new Error("transport unavailable"));
    await renderCommercialAdminRoute();

    expect(
      await screen.findByText(
        "Não foi possível validar a autorização neste momento.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Área protegida de orçamentos"),
    ).not.toBeInTheDocument();
  });

  it("shows the unavailable page for payment routes while subscriptions are disabled", async () => {
    mocks.getUser.mockResolvedValue({ id: "administrator-1" });
    mocks.hasAdminAccess.mockResolvedValue(true);
    mocks.pathname = "/admin/pagamentos";
    await renderCommercialAdminRoute();

    expect(
      await screen.findByText("Fila de comprovantes de pagamento indisponível"),
    ).toBeInTheDocument();
  });

  it("renders the existing admin workspace only after active grants are verified", async () => {
    mocks.getUser.mockResolvedValue({ id: "administrator-1" });
    mocks.hasAdminAccess.mockResolvedValue(true);
    await renderCommercialAdminRoute();

    expect(
      await screen.findByText("Área protegida de orçamentos"),
    ).toBeInTheDocument();
    expect(mocks.hasAdminAccess).toHaveBeenCalledOnce();
  });

  it("keeps the new store panel behind the same administrative grants", async () => {
    mocks.getUser.mockResolvedValue({ id: "customer-1" });
    mocks.hasAdminAccess.mockResolvedValue(false);
    mocks.pathname = "/painel/pedidos/11111111-1111-4111-8111-111111111111";
    await renderCommercialAdminRoute();

    expect(
      await screen.findByText(
        "Sua conta não possui autorização administrativa ativa.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Painel novo da loja")).not.toBeInTheDocument();
  });

  it("sends guests of the new store panel to the new access page and back", async () => {
    mocks.getUser.mockResolvedValue(null);
    mocks.pathname = "/painel/catalogo";
    await renderCommercialAdminRoute();

    await waitFor(() =>
      expect(screen.getByTestId("current-location")).toHaveTextContent(
        "/login?depois=%2Fpainel%2Fcatalogo",
      ),
    );
    expect(screen.queryByText("Painel novo da loja")).not.toBeInTheDocument();
  });
});
