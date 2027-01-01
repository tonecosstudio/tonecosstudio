import { cleanup, render, screen, waitFor } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import type { ComponentType, ReactNode } from "react";

/** Abre as telas de verdade, com os dados de exemplo do ambiente local. */
const state = vi.hoisted(() => ({ start: "/" }));
vi.mock("react-router-dom", async (load) => ({
  ...(await load<typeof import("react-router-dom")>()),
  BrowserRouter: ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[state.start]}>{children}</MemoryRouter>
  ),
}));

let App: ComponentType;
beforeAll(async () => {
  vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "true");
  vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "false");
  vi.stubEnv("VITE_PREVIEW_READ_ONLY", "false");
  vi.stubEnv("VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE", "true");
  App = (await import("@/TonecosCommercialApp")).default;
}, 60_000);
beforeEach(() => {
  // O jsdom não tem janela modal nem rolagem.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Promise.reject(new Error("sem rede no teste"))),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function open(path: string) {
  state.start = path;
  render(
    <HelmetProvider>
      <App />
    </HelmetProvider>,
  );
  await waitFor(
    () =>
      expect(
        screen.queryAllByRole("heading", { level: 1 }).length,
      ).toBeGreaterThan(0),
    { timeout: 8000 },
  );
  return screen
    .getAllByRole("heading", { level: 1 })
    .map((node) => node.textContent)
    .join(" | ");
}

describe("cada tela abre com o seu título", () => {
  it.each([
    ["/", "Seu herói saiu da tela"],
    ["/modelos", "Catálogo"],
    ["/colecoes", "Um personagem por mês"],
    ["/colecoes/akatsuki", "Akatsuki"],
    ["/como-funciona", "Do seu pedido até a sua estante"],
    ["/contato", "Fale com a gente"],
    ["/termos", "Termos de uso"],
    ["/privacidade", "Privacidade"],
    ["/desejos", "Lista de desejos"],
    ["/solicitar-orcamento", "Qual peça você quer?"],
    ["/login", "Crie seu card de colecionador"],
    ["/recuperar-senha", "Esqueceu a senha? Acontece"],
    ["/nao-existe", "Este card ainda não foi revelado"],
    ["/minha-conta", "Oi, Marina"],
    ["/minha-conta/pedidos", "Meus pedidos"],
    ["/minha-conta/estante", "Minha estante"],
    ["/minha-conta/colecoes", "Minhas coleções"],
    ["/minha-conta/avisos", "Avisos"],
    ["/minha-conta/coins", "Coins"],
    ["/minha-conta/rank", "Meu rank"],
    ["/minha-conta/dados", "Meus dados"],
    ["/painel", "coisas esperando você"],
    ["/painel/pedidos", "Pedidos"],
    ["/painel/clientes", "Clientes"],
    ["/painel/registros", "Registros"],
    ["/painel/catalogo", "Catálogo"],
    ["/painel/colecoes", "Coleções"],
    ["/painel/coins", "Coins"],
    ["/painel/calculadora", "Calculadora"],
    ["/painel/regras", "Regras"],
    ["/painel/ferramentas", "Ferramentas"],
    ["/minha-conta/pedidos/o1", "Kratos 6 Diorama"],
    ["/painel/pedidos/p1", "Roronoa Zoro 3 Diorama"],
    ["/painel/pedidos/p3", "Johnny Silverhand"],
    ["/painel/pedidos/p6", "Guts, a armadura"],
    ["/painel/pedidos/p8", "Mulher Maravilha"],
    ["/painel/clientes/bia", "Beatriz Lima"],
  ])("%s", async (path, title) => {
    expect(await open(path)).toContain(title);
  });
});
