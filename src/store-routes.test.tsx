import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { ReactNode } from "react";

/** Monta o app comercial de verdade, com cada página trocada por uma placa. */
const state = vi.hoisted(() => ({ start: "/" }));
vi.mock("react-router-dom", async (load) => ({
  ...(await load<typeof import("react-router-dom")>()),
  BrowserRouter: ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[state.start]}>
      {children}
      <Where />
    </MemoryRouter>
  ),
}));
function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}
const page = (name: string) => ({ default: () => <h1>{name}</h1> });
vi.mock("@/config/tonecos-commercial-authority", () => ({
  assertTonecosCommercialEnabled: () => undefined,
}));
vi.mock("@/services/customer/tonecos-account-service", () => ({
  getTonecosCurrentUser: async () => ({ id: "a" }),
  isTonecosLocalPreviewEnabled: () => false,
}));
vi.mock("@/services/auth/tonecos-admin-access", () => ({
  hasTonecosAdminAccess: async () => true,
}));
vi.mock("@/services/catalog/prefetch-landing-recent", () => ({
  startLandingRecentPrefetch: () => undefined,
}));
vi.mock("@/services/catalog/prefetch-catalog-models", () => ({
  startCatalogModelsPrefetch: () => undefined,
}));
vi.mock("@/pages/commercial/TonecosCommercialNav", () => ({
  default: () => null,
}));
vi.mock("@/pages/HomeRank", () => page("home"));
vi.mock("@/pages/home-rank/RankCatalogPage", () => page("catálogo"));
vi.mock("@/pages/home-rank/RankModelPage", () => page("peça"));
vi.mock("@/pages/home-rank/RankCharacterPage", () => page("personagem"));
vi.mock("@/pages/home-rank/RankCollectionPage", () => page("coleção"));
vi.mock("@/pages/home-rank/RankAccountPage", () => page("conta"));
vi.mock("@/pages/home-rank/RankAccessPage", () => page("acesso"));
vi.mock("@/pages/home-rank/RankSubscribePage", () => page("assinar"));
vi.mock("@/pages/home-rank/RankNotFoundPage", () => page("não existe"));
vi.mock("@/pages/home-rank/RankAdminGate", () => page("conferindo"));
vi.mock("@/pages/home-rank/AdminDeskPage", () => page("painel"));
vi.mock("@/pages/commercial/TonecosAdminHomePage", () => page("ferramentas"));

async function open(address: string, accounts = "true") {
  vi.resetModules();
  vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "true");
  vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "false");
  vi.stubEnv("VITE_PREVIEW_READ_ONLY", "false");
  vi.stubEnv("VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE", accounts);
  state.start = address;
  const { default: App } = await import("./TonecosCommercialApp");
  render(
    <HelmetProvider>
      <App />
    </HelmetProvider>,
  );
}

beforeEach(
  () =>
    window.scrollTo === undefined ||
    vi.spyOn(window, "scrollTo").mockImplementation(() => undefined),
);
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const ID = "22222222-2222-4222-8222-222222222222";
describe("endereços da loja", () => {
  it.each([
    ["/", "home", "/"],
    ["/modelos", "catálogo", "/modelos"],
    ["/modelos/bane", "peça", "/modelos/bane"],
    ["/modelos/personagem/bane", "personagem", "/modelos/personagem/bane"],
    ["/universo/games", "catálogo", "/universo/games"],
    ["/universo", "catálogo", "/modelos"],
    ["/colecoes/akatsuki", "coleção", "/colecoes/akatsuki"],
    ["/colecoes/akatsuki/assinar", "assinar", "/assinar?colecao=akatsuki"],
    ["/login?next=%2Fadmin", "acesso", "/login?next=%2Fadmin"],
    ["/perfil/pedidos", "conta", "/minha-conta/pedidos"],
    [`/home-rank/conta/pedidos/${ID}`, "conta", `/minha-conta/pedidos/${ID}`],
    ["/painel/pedidos", "painel", "/painel/pedidos"],
    ["/admin", "ferramentas", "/admin"],
    ["/nao-existe", "não existe", "/nao-existe"],
  ])("%s abre %s", async (address, title, where) => {
    await open(address);
    expect(
      await screen.findByRole("heading", { name: title }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId("where")).toHaveTextContent(where),
    );
  });
  it("com as contas fechadas, a equipe entra e o cliente volta à home", async () => {
    await open("/login", "false");
    expect(
      await screen.findByRole("heading", { name: "acesso" }),
    ).toBeInTheDocument();
    cleanup();
    vi.stubEnv("DEV", false);
    await open("/minha-conta", "false");
    expect(
      await screen.findByRole("heading", { name: "home" }),
    ).toBeInTheDocument();
  });
});
