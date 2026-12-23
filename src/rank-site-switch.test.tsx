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
vi.mock("@/config/tonecos-commercial-authority", () => ({ assertTonecosCommercialEnabled: () => undefined }));
vi.mock("@/services/customer/tonecos-account-service", () => ({ getTonecosCurrentUser: async () => ({ id: "a" }), isTonecosLocalPreviewEnabled: () => false }));
vi.mock("@/services/auth/tonecos-admin-access", () => ({ hasTonecosAdminAccess: async () => true }));
vi.mock("@/services/catalog/prefetch-landing-recent", () => ({ startLandingRecentPrefetch: () => undefined }));
vi.mock("@/services/catalog/prefetch-catalog-models", () => ({ startCatalogModelsPrefetch: () => undefined }));
vi.mock("@/pages/commercial/TonecosCommercialNav", () => ({ default: () => null }));
vi.mock("@/pages/HomeRank", () => page("home nova"));
vi.mock("@/pages/LandingPage", () => page("home anterior"));
vi.mock("@/pages/home-rank/RankCatalogPage", () => page("catálogo novo"));
vi.mock("@/pages/CatalogModelsArcade", () => page("catálogo anterior"));
vi.mock("@/pages/CatalogArcade", () => page("universo anterior"));
vi.mock("@/pages/home-rank/RankModelPage", () => page("peça nova"));
vi.mock("@/pages/home-rank/RankCharacterPage", () => page("personagem novo"));
vi.mock("@/pages/home-rank/RankCollectionPage", () => page("coleção nova"));
vi.mock("@/pages/home-rank/RankAccountPage", () => page("conta nova"));
vi.mock("@/pages/home-rank/RankAccessPage", () => page("acesso novo"));
vi.mock("@/pages/home-rank/RankSubscribePage", () => page("assinar novo"));
vi.mock("@/pages/home-rank/RankNotFoundPage", () => page("não existe"));
vi.mock("@/pages/home-rank/RankAdminGate", () => page("conferindo"));
vi.mock("@/pages/home-rank/AdminDeskPage", () => page("painel novo"));
vi.mock("@/pages/commercial/TonecosAccountPage", () => page("acesso anterior"));
vi.mock("@/pages/commercial/TonecosAdminHomePage", () => page("painel anterior"));

async function open(address: string, live: boolean) {
  vi.resetModules();
  vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "true");
  vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "false");
  vi.stubEnv("VITE_PREVIEW_READ_ONLY", "false");
  vi.stubEnv("VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE", "true");
  vi.stubEnv("VITE_TONART_RANK_SITE", String(live));
  state.start = address;
  const { default: App } = await import("./TonecosCommercialApp");
  render(
    <HelmetProvider>
      <App />
    </HelmetProvider>,
  );
}

beforeEach(() => window.scrollTo === undefined || vi.spyOn(window, "scrollTo").mockImplementation(() => undefined));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const ID = "22222222-2222-4222-8222-222222222222";
describe("troca para a nova identidade", () => {
  it.each([
    ["/", "home nova", "/"],
    ["/modelos", "catálogo novo", "/modelos"],
    ["/modelos/bane", "peça nova", "/modelos/bane"],
    ["/modelos/personagem/bane", "personagem novo", "/modelos/personagem/bane"],
    ["/universo/games", "catálogo novo", "/universo/games"],
    ["/universo", "catálogo novo", "/modelos"],
    ["/colecoes/akatsuki", "coleção nova", "/colecoes/akatsuki"],
    ["/colecoes/akatsuki/assinar", "assinar novo", "/assinar?colecao=akatsuki"],
    ["/login?next=%2Fadmin", "acesso novo", "/login?next=%2Fadmin"],
    ["/perfil/pedidos", "conta nova", "/minha-conta/pedidos"],
    [`/home-rank/conta/pedidos/${ID}`, "conta nova", `/minha-conta/pedidos/${ID}`],
    ["/painel/pedidos", "painel novo", "/painel/pedidos"],
    ["/admin", "painel anterior", "/admin"],
    ["/nao-existe", "não existe", "/nao-existe"],
  ])("ligada: %s abre %s", async (address, title, where) => {
    await open(address, true);
    expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(where));
  });
  it.each([
    ["/", "home anterior"],
    ["/modelos", "catálogo anterior"],
    ["/universo/games", "universo anterior"],
    ["/login", "acesso anterior"],
    ["/admin", "painel anterior"],
    ["/home-rank", "home nova"],
    ["/home-rank/catalogo/universo/games", "catálogo novo"],
    ["/home-rank/nao-existe", "não existe"],
  ])("desligada: %s abre %s", async (address, title) => {
    await open(address, false);
    expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
  });
});
