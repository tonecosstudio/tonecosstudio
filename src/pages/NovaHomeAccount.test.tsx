import { fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NovaHomeAccount from "./NovaHomeAccount";

const coinsRules = {
  cashbackBasePercent: 5,
  cashbackCollectorPercent: 7,
  cashbackLegendPercent: 8,
  usageCapPercent: 40,
  planBonusPerPiece: 10,
};

vi.mock("@/hooks/useCoinsRules", () => ({
  useCoinsRules: () => ({
    data: { rules: coinsRules, source: "supabase" },
    isPending: false,
    isError: false,
  }),
  levelForPiecesReceived: (
    piecesReceived: number,
    rules: typeof coinsRules,
  ) => {
    if (piecesReceived >= 12)
      return {
        minPieces: 12,
        name: "LENDA",
        cashbackPercent: rules.cashbackLegendPercent,
      };
    if (piecesReceived >= 6)
      return {
        minPieces: 6,
        name: "GUARDIÃO",
        cashbackPercent: rules.cashbackCollectorPercent,
      };
    if (piecesReceived >= 3)
      return {
        minPieces: 3,
        name: "COLECIONADOR",
        cashbackPercent: rules.cashbackCollectorPercent,
      };
    if (piecesReceived >= 1)
      return {
        minPieces: 1,
        name: "ENTUSIASTA",
        cashbackPercent: rules.cashbackBasePercent,
      };
    return {
      minPieces: 0,
      name: "SEM NÍVEL",
      cashbackPercent: rules.cashbackBasePercent,
    };
  },
}));

/** Page usa SEOHead/Helmet: sem HelmetProvider o Helmet quebra (padrão do projeto). */
function renderAccount() {
  return render(
    <HelmetProvider>
      <NovaHomeAccount />
    </HelmetProvider>,
  );
}

describe("NovaHomeAccount page", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the example profile and the five tabs, without the excluded tabs", () => {
    renderAccount();
    expect(
      screen.getByRole("heading", { name: /Minha conta/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Conta de exemplo/)).toBeInTheDocument();
    expect(screen.getByText("164 Coins")).toBeInTheDocument();
    // Perfil no topo + cartão "Seu nível" na visão geral.
    expect(screen.getAllByText("GUARDIÃO")).toHaveLength(2);
    // Só o cartão de perfil casa o regex inteiro: na visão geral, "Lenda" está num <b>.
    expect(screen.getAllByText(/11 de 12 peças rumo ao Lenda/)).toHaveLength(1);
    expect(screen.getAllByText("7% por pedido")).toHaveLength(2);
    for (const label of [
      "Visão geral",
      "Pedidos e produção",
      "Coins",
      "Níveis",
      "Meus dados",
    ]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
    for (const excluded of ["Orçamentos", "Pagamentos", "Avisos", "Suporte"]) {
      expect(
        screen.queryByRole("tab", { name: excluded }),
      ).not.toBeInTheDocument();
    }
    expect(
      screen.getByRole("link", { name: /Voltar para a nova home/ }),
    ).toHaveAttribute("href", "/nova-home");
  });

  it("uses the concept header and footer instead of the global catalog chrome", () => {
    renderAccount();
    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("link", { name: "Personagens" }),
    ).toHaveAttribute("href", "/nova-home#personagens");
    expect(
      within(header).getByRole("link", { name: "Coins & Níveis" }),
    ).toHaveAttribute("href", "/nova-home#coins");
    const footer = screen.getByRole("contentinfo");
    expect(
      within(footer).getByRole("link", {
        name: /Instagram → @tonecosstudios/,
      }),
    ).toHaveAttribute("href", "https://www.instagram.com/tonecosstudios/");
    expect(
      screen.queryByText(/Catálogo em organização/),
    ).not.toBeInTheDocument();
  });

  it("shows the production order with the bench photo in the overview", () => {
    renderAccount();
    expect(screen.getByText("Zoro")).toBeInTheDocument();
    expect(screen.getByText("Pintura Artesanal")).toBeInTheDocument();
    expect(screen.getByText("4 de 12 peças")).toBeInTheDocument();
    expect(screen.getByText("Guardião da Akatsuki")).toBeInTheDocument();
    expect(screen.getByText("Mestre da Akatsuki")).toBeInTheDocument();
    expect(screen.getByText("Akatsuki Completa")).toBeInTheDocument();
    expect(
      screen.getByAltText("Foto da bancada de produção — exemplo"),
    ).toHaveAttribute("src", "/nova-home/conta-producao.webp");
    expect(screen.getByAltText("Coleção Akatsuki — exemplo")).toHaveAttribute(
      "src",
      "/nova-home/conta-colecao.webp",
    );
  });

  it("switches to the Coins tab with balance, statement note and the 40% cap", () => {
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Coins" }));
    expect(screen.getByText("Saldo de Coins")).toBeInTheDocument();
    expect(
      screen.getByText(/Nenhuma movimentação detalhada neste exemplo/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Regra do teto de 40%/)).toBeInTheDocument();
    expect(screen.getByText(/até 40% do valor da peça/)).toBeInTheDocument();
  });

  it("switches to the Levels tab with the collector levels and the collection levels", () => {
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Níveis" }));
    expect(screen.getByText("Níveis de colecionador")).toBeInTheDocument();
    expect(screen.getByText("Níveis da coleção Akatsuki")).toBeInTheDocument();
    expect(screen.getByText(/faltam 2/)).toBeInTheDocument();
    expect(screen.getByText(/faltam 8/)).toBeInTheDocument();
  });

  it("switches to the data tab without inventing personal data", () => {
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Meus dados" }));
    expect(screen.getByText("Meus dados")).toBeInTheDocument();
    expect(screen.getAllByText("Não informado neste exemplo")).toHaveLength(4);
    expect(
      screen.getByRole("switch", { name: "Atualizações de produção" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("switches to the orders tab with the Zoro stepper", () => {
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    expect(screen.getByText(/Etapas da produção/)).toBeInTheDocument();
    expect(screen.getByText("Em Impressão 3D")).toBeInTheDocument();
    expect(screen.getByText("Entregue")).toBeInTheDocument();
  });
});
