import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/config/canonical-catalog-endpoint", () => ({
  CANONICAL_CATALOG_API_BASE: "https://catalog.example.test/catalogo-api/",
  CATALOG_SOURCE: "worker",
}));
vi.mock("@/components/layouts/Page", () => ({
  Page: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/arcade/ArcadeLayout", () => ({
  ArcadeCard: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ArcadeSectionTitle: ({ children }: { children: ReactNode }) => (
    <h2>{children}</h2>
  ),
  ArcadeCTA: () => <div>Conheça o acervo</div>,
}));
vi.mock("@/components/arcade/ArcadeEffects", () => ({
  FloatingParticles: () => null,
}));

import LandingPage from "./LandingPage";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// Decisões do dono registradas neste teste (21/12/2026):
// 1) a caixa "EM CONSTRUÇÃO" saiu do hero da LandingPage (~17:40);
// 2) o letreiro sob o hero mantém os 6 itens, incl. "Ganhe TONART Coins" (~17:41);
// 3) este teste foi atualizado no mesmo PR por autorização expressa dele (~17:43).
describe("TONART public Home during image review", () => {
  it("keeps Home and recent-model navigation available during targeted SpecialSTL review", async () => {
    vi.stubEnv("VITE_PREVIEW_READ_ONLY", "true");
    vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "true");
    const fetcher = vi.fn(async () => Response.json({ items: [] }));
    vi.stubGlobal("fetch", fetcher);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("link", { name: /VER CATÁLOGO/ })).toHaveAttribute(
      "href",
      "/catalogo",
    );
    expect(
      screen.queryByRole("link", { name: /CONHEÇA O ESTÚDIO/ }),
    ).not.toBeInTheDocument();
    // Decisão do dono (21/12/2026 ~17:40): a caixa "EM CONSTRUÇÃO" saiu
    // do hero — a home não anuncia mais obra em andamento.
    expect(screen.queryByText("EM CONSTRUÇÃO")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/curadoria ainda está em andamento/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Fale com a TONART/ }),
    ).toHaveAttribute("href", "/contato");
    expect(
      screen.queryByRole("heading", { name: /Black Friday/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: /Escolher modelos|Consultar meus Coins/,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Referências em curadoria" }),
    ).not.toBeInTheDocument();
    view.unmount();
    client.clear();
  });

  it("keeps the pre-sale entry and Coins hidden until the launch is authorized", () => {
    vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "true");
    vi.stubEnv("VITE_PREVIEW_READ_ONLY", "false");
    vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "false");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ items: [] })),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Commercial shell does not authorize advertising a discount before offers exist.
    expect(screen.queryByText(/Até 50% de desconto/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Escolher modelos/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: /Acessar minha carteira|Consultar meus Coins/,
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Pré-venda TONART/)).not.toBeInTheDocument();
    // Exceção nomeada do letreiro (decisão do dono, 21/12/2026 ~17:41):
    // os 6 itens da barra sob o hero foram mantidos, incluindo
    // "★ Ganhe TONART Coins" — ciente de que a ativação dos Coins é ato
    // separado. Fora do letreiro, nenhum texto de Coins aparece na home:
    // as ocorrências são o item do letreiro duplicado na track (2×) e a
    // lista acessível sr-only do mesmo letreiro (auditoria UI/UX item 9,
    // leva 2 — a faixa animada é decorativa e a lista é a sua gêmea
    // para leitores de tela).
    const coinsMentions = screen.getAllByText(/TONART Coins/);
    expect(coinsMentions).toHaveLength(3);
    for (const mention of coinsMentions) {
      expect(mention.textContent).toBe("★ Ganhe TONART Coins");
    }

    view.unmount();
    client.clear();
  });
});
