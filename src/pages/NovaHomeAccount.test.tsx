import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NovaHomeAccount from "./NovaHomeAccount";
import { CORREIOS_TRACKING_BASE_URL } from "@/lib/tracking-links";

const coinsRules = {
  cashbackBasePercent: 5,
  cashbackCollectorPercent: 7,
  cashbackLegendPercent: 8,
  usageCapPercent: 40,
  planBonusPerPiece: 10,
};

const realAccountState = vi.hoisted(() => ({
  data: { status: "unavailable" } as unknown,
}));

vi.mock("@/hooks/useRealTonecosAccount", () => ({
  useRealTonecosAccount: () => ({
    data: realAccountState.data,
    isPending: false,
    isError: false,
  }),
}));

const coinsRulesState = vi.hoisted(() => ({ pending: false }));

vi.mock("@/hooks/useCoinsRules", () => ({
  useCoinsRules: () => ({
    data: coinsRulesState.pending
      ? undefined
      : { rules: coinsRules, source: "supabase" },
    isPending: coinsRulesState.pending,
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
  nextLevelForPiecesReceived: (
    piecesReceived: number,
    rules: typeof coinsRules,
  ) => {
    if (piecesReceived >= 36) return null;
    if (piecesReceived >= 24)
      return {
        minPieces: 36,
        name: "IMORTAL",
        cashbackPercent: rules.cashbackLegendPercent,
      };
    if (piecesReceived >= 12)
      return {
        minPieces: 24,
        name: "MESTRE",
        cashbackPercent: rules.cashbackLegendPercent,
      };
    if (piecesReceived >= 6)
      return {
        minPieces: 12,
        name: "LENDA",
        cashbackPercent: rules.cashbackLegendPercent,
      };
    if (piecesReceived >= 3)
      return {
        minPieces: 6,
        name: "GUARDIÃO",
        cashbackPercent: rules.cashbackCollectorPercent,
      };
    if (piecesReceived >= 1)
      return {
        minPieces: 3,
        name: "COLECIONADOR",
        cashbackPercent: rules.cashbackCollectorPercent,
      };
    return {
      minPieces: 1,
      name: "ENTUSIASTA",
      cashbackPercent: rules.cashbackBasePercent,
    };
  },
}));


const fetchNotificationPreferences = vi.fn();
const updateNotificationPreferences = vi.fn();

vi.mock("@/services/customer/notification-preferences-service", () => ({
  fetchNotificationPreferences: (...args: unknown[]) =>
    fetchNotificationPreferences(...args),
  updateNotificationPreferences: (...args: unknown[]) =>
    updateNotificationPreferences(...args),
}));

const ALL_PREFS_ON = {
  production_stage_updates: true,
  item_shipped: true,
  item_delivered: true,
  marketing_emails: true,
};


const loadMoreRealAccountOrders = vi.fn();
const loadMoreRealAccountCoinEntries = vi.fn();

vi.mock("@/services/account/tonart-real-account", () => ({
  loadMoreRealAccountOrders: (...args: unknown[]) =>
    loadMoreRealAccountOrders(...args),
  loadMoreRealAccountCoinEntries: (...args: unknown[]) =>
    loadMoreRealAccountCoinEntries(...args),
  COIN_ENTRIES_PAGE_SIZE: 20,
  QUOTE_PAGE_SIZE: 10,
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
    realAccountState.data = { status: "unavailable" } as unknown;
    coinsRulesState.pending = false;
    fetchNotificationPreferences.mockReset();
    fetchNotificationPreferences.mockResolvedValue({ ...ALL_PREFS_ON });
    updateNotificationPreferences.mockReset();
    updateNotificationPreferences.mockResolvedValue({ ...ALL_PREFS_ON });
    loadMoreRealAccountOrders.mockReset();
    loadMoreRealAccountCoinEntries.mockReset();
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
    expect(screen.getAllByText(/11 de 12 peças rumo ao LENDA/)).toHaveLength(1);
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
    ).toHaveAttribute("href", "/");
  });

  it("uses the concept header and footer instead of the global catalog chrome", () => {
    renderAccount();
    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("link", { name: "Personagens" }),
    ).toHaveAttribute("href", "/#personagens");
    expect(
      within(header).getByRole("link", { name: "Coins & Níveis" }),
    ).toHaveAttribute("href", "/#coins");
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
      screen.getByText(/Emblema bloqueado até completar as 12 peças/),
    ).toBeInTheDocument();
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

  it("shows the real account when the commercial services return one", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 25,
        coinsNextExpiryAt: "2027-03-01T12:00:00.000Z",
        coinEntries: [
          {
            id: "c0000000-0000-4000-8000-000000000001",
            delta: 100,
            type: "admin_credit",
            reason: "Bônus de boas-vindas",
            createdAt: "2026-11-12T16:00:00.000Z",
          },
        ],
        piecesOwned: null,
        orders: [
          {
            id: "a0000000-0000-4000-8000-000000000001",
            createdAt: "2026-11-10T12:00:00.000Z",
            status: "pending",
            modelSummary: "naruto",
            itemsCount: 1,
            quotedAmount: 300,
            depositAmount: 50,
            remainingAmount: 250,
            paymentStatus: null,
            currentStage: null,
          },
        ],
      },
    } as unknown;
    renderAccount();
    expect(screen.queryByText(/Conta de exemplo/)).not.toBeInTheDocument();
    expect(screen.getByText("Olá, Cliente Real.")).toBeInTheDocument();
    expect(screen.getByText("150 Coins")).toBeInTheDocument();
    expect(screen.getAllByText("A confirmar")).toHaveLength(2);
    expect(screen.getByText("naruto")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Ver conta completa/ }),
    ).toHaveAttribute("href", "/perfil");
    fireEvent.click(screen.getByRole("tab", { name: "Coins" }));
    expect(screen.getByText("+100 Coins")).toBeInTheDocument();
    expect(screen.getByText("Bônus de boas-vindas")).toBeInTheDocument();
    expect(screen.getAllByText(/Bônus vencem a partir de/)).toHaveLength(2);
    expect(screen.getByText("01/03/2027")).toBeInTheDocument();
    expect(
      screen.getByText(/25 Coins de bônus já venceram/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Meus dados" }));
    expect(screen.getByText("Cliente Real")).toBeInTheDocument();
    expect(screen.getByText("cliente@exemplo.br")).toBeInTheDocument();
    expect(screen.getAllByText("Só no perfil completo")).toHaveLength(2);
  });

  it("shows the shipment tracking in the orders tab for a real order (L3)", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [
          {
            id: "a0000000-0000-4000-8000-000000000002",
            createdAt: "2026-11-10T12:00:00.000Z",
            status: "shipped",
            modelSummary: "naruto",
            itemsCount: 1,
            quotedAmount: 300,
            depositAmount: 50,
            remainingAmount: 250,
            paymentStatus: null,
            currentStage: "shipped",
            trackingCode: "AA123456789BR",
            trackingCarrier: "Correios",
          },
        ],
      },
    } as unknown;
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    const link = screen.getByRole("link", { name: "AA123456789BR" });
    expect(link).toHaveAttribute(
      "href",
      `${CORREIOS_TRACKING_BASE_URL}?objeto=AA123456789BR`,
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
  });

  it("copies the tracking code from the orders tab (L3)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [
          {
            id: "a0000000-0000-4000-8000-000000000002",
            createdAt: "2026-11-10T12:00:00.000Z",
            status: "shipped",
            modelSummary: "naruto",
            itemsCount: 1,
            quotedAmount: 300,
            depositAmount: 50,
            remainingAmount: 250,
            paymentStatus: null,
            currentStage: "shipped",
            trackingCode: "AA123456789BR",
            trackingCarrier: "Correios",
          },
        ],
      },
    } as unknown;
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
    expect(writeText).toHaveBeenCalledWith("AA123456789BR");
    expect(
      await screen.findByRole("button", { name: "Copiado" }),
    ).toBeInTheDocument();
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("keeps the tracking as plain text when the code is not linkable (L3)", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [
          {
            id: "a0000000-0000-4000-8000-000000000002",
            createdAt: "2026-11-10T12:00:00.000Z",
            status: "shipped",
            modelSummary: "naruto",
            itemsCount: 1,
            quotedAmount: 300,
            depositAmount: 50,
            remainingAmount: 250,
            paymentStatus: null,
            currentStage: "shipped",
            trackingCode: "AB",
            trackingCarrier: "Correios",
          },
        ],
      },
    } as unknown;
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    expect(
      screen.getByText(/Rastreio: Correios · AB/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "AB" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copiar" }),
    ).not.toBeInTheDocument();
  });

  it("shows the earned emblem for a complete real collection", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 12,
        akatsukiOwned: 12,
        akatsukiTotal: 12,
        orders: [],
      },
    } as unknown;
    renderAccount();
    expect(
      screen.getByText(/Emblema conquistado — coleção completa/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Ranking da coleção a confirmar/),
    ).toBeInTheDocument();
  });

  it("switches to the orders tab with the Zoro stepper", () => {
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    expect(screen.getByText(/Etapas da produção/)).toBeInTheDocument();
    expect(screen.getByText("Em Impressão 3D")).toBeInTheDocument();
    expect(screen.getByText("Entregue")).toBeInTheDocument();
  });
  it("shows the real order status translated by the canonical map (L1)", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [
          {
            id: "a0000000-0000-4000-8000-000000000003",
            createdAt: "2026-11-10T12:00:00.000Z",
            status: "answered",
            modelSummary: "naruto",
            itemsCount: 1,
            quotedAmount: 300,
            depositAmount: 50,
            remainingAmount: 250,
            paymentStatus: null,
            currentStage: null,
          },
        ],
      },
    } as unknown;
    renderAccount();
    expect(screen.getByText(/Status: Respondido/)).toBeInTheDocument();
    expect(screen.queryByText("answered")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    expect(screen.getByText("Respondido")).toBeInTheDocument();
    expect(screen.queryByText("answered")).not.toBeInTheDocument();
  });

  it("does not invent a level while the coins rules are pending (L6)", () => {
    coinsRulesState.pending = true;
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 2,
        orders: [],
      },
    } as unknown;
    renderAccount();
    // Sem as regras resolvidas, nenhum bloco afirma Guardião/7%: tudo
    // fica "a confirmar" até o nível existir de verdade.
    expect(screen.queryByText("Guardião")).not.toBeInTheDocument();
    expect(screen.queryByText("7% por pedido")).not.toBeInTheDocument();
    expect(
      screen.getAllByText("A confirmar").length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getAllByText("a confirmar por pedido").length,
    ).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByRole("tab", { name: "Coins" }));
    expect(screen.queryByText("Guardião")).not.toBeInTheDocument();
    expect(screen.queryByText("7% por pedido")).not.toBeInTheDocument();
    // Faixa do topo + bloco "Saldo de Coins": os dois em "a confirmar".
    expect(
      screen.getAllByText("a confirmar por pedido").length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("derives the level progress from the next level, not literals (L7)", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 13,
        akatsukiOwned: 6,
        akatsukiTotal: 12,
        orders: [],
      },
    } as unknown;
    renderAccount();
    // 13 peças: o próximo nível é o Mestre (24) — a faixa não pode
    // mais dizer "Lenda alcançado" com Mestre/Imortal acima.
    expect(
      screen.getByText(/13 de 24 peças rumo ao MESTRE/),
    ).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", {
      name: "Progresso rumo ao nível MESTRE",
    });
    expect(bar).toHaveAttribute("aria-valuemax", "24");
    expect(bar).toHaveAttribute("aria-valuenow", "13");
    fireEvent.click(screen.getByRole("tab", { name: "Níveis" }));
    // Guardião da coleção pela constante nomeada (6) e Mestre pelo
    // total real da coleção (12), sem literais nas telas.
    expect(
      screen.getByText("Alcançado — você tem 6 peças da Akatsuki ou mais."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Você tem 6 de 12 peças — faltam 6."),
    ).toBeInTheDocument();
  });

  it("shows the resolved model name as the order title (L2)", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 0,
        coinsTotalEarned: 0,
        coinsTotalSpent: 0,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        akatsukiOwned: null,
        akatsukiTotal: 12,
        orders: [
          {
            id: "a0000000-0000-4000-8000-000000000004",
            createdAt: "2026-11-10T12:00:00.000Z",
            status: "answered",
            modelSummary: "Naruto Uzumaki",
            itemsCount: 1,
            quotedAmount: 300,
            depositAmount: 50,
            remainingAmount: 250,
            paymentStatus: null,
            currentStage: null,
          },
        ],
      },
    } as unknown;
    renderAccount();
    expect(screen.getByText("Naruto Uzumaki")).toBeInTheDocument();
    expect(screen.queryByText("naruto")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    expect(screen.getByText("Naruto Uzumaki")).toBeInTheDocument();
  });

  it("confirms the collection footer when the owned count is known (L8)", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        akatsukiOwned: 4,
        akatsukiTotal: 12,
        orders: [],
      },
    } as unknown;
    renderAccount();
    expect(
      screen.getByText(
        /Quantidade confirmada pelas entregas registradas na sua conta/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Quantidade de peças da coleção a confirmar/),
    ).not.toBeInTheDocument();
  });

  it("keeps the collection footer unconfirmed when the count is unknown (L8)", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [],
      },
    } as unknown;
    renderAccount();
    expect(
      screen.getByText(
        /Quantidade de peças da coleção a confirmar — sem fonte verificada no momento/,
      ),
    ).toBeInTheDocument();
  });


  it("loads the real notification preferences in the data tab (L10)", async () => {
    fetchNotificationPreferences.mockResolvedValue({
      production_stage_updates: true,
      item_shipped: false,
      item_delivered: true,
      marketing_emails: true,
    });
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [],
      },
    } as unknown;
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Meus dados" }));
    expect(
      await screen.findByRole("switch", { name: "Avisos de envio" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByRole("switch", { name: "Atualizações de produção" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByText(/não podem ser desligados/),
    ).toBeInTheDocument();
  });

  it("saves a preference toggle through the service (L10)", async () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [],
      },
    } as unknown;
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Meus dados" }));
    const toggle = await screen.findByRole("switch", {
      name: "Novidades e ofertas",
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(updateNotificationPreferences).toHaveBeenCalledWith({
        marketing_emails: false,
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("switch", { name: "Novidades e ofertas" }),
      ).toHaveAttribute("aria-checked", "false"),
    );
  });

  it("reverts the switch and warns when saving a preference fails (L10)", async () => {
    updateNotificationPreferences.mockRejectedValue(
      new Error("rpc unavailable"),
    );
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [],
      },
    } as unknown;
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Meus dados" }));
    const toggle = await screen.findByRole("switch", {
      name: "Novidades e ofertas",
    });
    fireEvent.click(toggle);
    expect(
      await screen.findByText(/Não foi possível salvar agora/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: "Novidades e ofertas" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("warns honestly when the real preferences cannot load (L10)", async () => {
    fetchNotificationPreferences.mockRejectedValue(
      new Error("column missing"),
    );
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [],
      },
    } as unknown;
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Meus dados" }));
    expect(
      await screen.findByText(
        /Não foi possível carregar suas preferências agora/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "Atualizações de produção" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "Novidades e ofertas" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the example preferences local (L10)", () => {
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Meus dados" }));
    fireEvent.click(
      screen.getByRole("switch", { name: "Novidades e coleções" }),
    );
    expect(
      screen.getByRole("switch", { name: "Novidades e coleções" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(fetchNotificationPreferences).not.toHaveBeenCalled();
    expect(updateNotificationPreferences).not.toHaveBeenCalled();
  });


  it("shows a collection delivery as an order card (L4)", () => {
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        piecesOwned: 4,
        orders: [
          {
            id: "d0000000-0000-4000-8000-000000000001",
            kind: "collection_delivery",
            createdAt: "2026-11-01T12:00:00.000Z",
            status: "shipped",
            modelSummary: "Itachi Uchiha",
            itemsCount: 1,
            quotedAmount: null,
            depositAmount: null,
            remainingAmount: null,
            paymentStatus: null,
            currentStage: null,
            trackingCode: "AA123456789BR",
            trackingCarrier: null,
          },
        ],
      },
    } as unknown;
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    // Título do cartão + linha de detalhe (a entrega não tem valores,
    // então o detalhe é o próprio título, pela conversão da view).
    expect(screen.getAllByText("Itachi Uchiha")).toHaveLength(2);
    expect(screen.getByText("Enviada")).toBeInTheDocument();
    expect(screen.getByText(/AA123456789BR/)).toBeInTheDocument();
    expect(
      screen.getByText(/Etapa a confirmar com o estúdio/),
    ).toBeInTheDocument();
  });


  it("pages the real orders until the total (L5)", async () => {
    const makeOrder = (n: number) => ({
      id: `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
      kind: "quote",
      createdAt: "2026-11-10T12:00:00.000Z",
      status: "pending",
      modelSummary: `Modelo ${n}`,
      itemsCount: 1,
      quotedAmount: null,
      depositAmount: null,
      remainingAmount: null,
      paymentStatus: null,
      currentStage: null,
      trackingCode: null,
      trackingCarrier: null,
    });
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: [],
        coinEntriesHasMore: false,
        piecesOwned: 4,
        orders: Array.from({ length: 10 }, (_, i) => makeOrder(i + 1)),
        ordersTotal: 23,
      },
    } as unknown;
    loadMoreRealAccountOrders.mockImplementation(
      async (offset: number) =>
        offset === 10
          ? Array.from({ length: 10 }, (_, i) => makeOrder(i + 11))
          : [21, 22, 23].map(makeOrder),
    );
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    // Título do cartão + linha de detalhe (sem valores no fixture, o
    // detalhe é o próprio título, pela conversão da view).
    expect(screen.getAllByText("Modelo 10")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Ver mais pedidos" }));
    expect(await screen.findAllByText("Modelo 20")).toHaveLength(2);
    expect(loadMoreRealAccountOrders).toHaveBeenCalledWith(10);
    fireEvent.click(screen.getByRole("button", { name: "Ver mais pedidos" }));
    expect(await screen.findAllByText("Modelo 23")).toHaveLength(2);
    expect(loadMoreRealAccountOrders).toHaveBeenCalledWith(20);
    expect(
      screen.queryByRole("button", { name: "Ver mais pedidos" }),
    ).not.toBeInTheDocument();
  });

  it("pages the coin statement and links the full wallet (L5)", async () => {
    const makeEntry = (n: number) => ({
      id: `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
      delta: 10,
      reason: `Movimento ${n}`,
      createdAt: "2026-11-12T16:00:00.000Z",
    });
    realAccountState.data = {
      status: "real",
      account: {
        displayName: "Cliente Real",
        email: "cliente@exemplo.br",
        coinsBalance: 150,
        coinsTotalEarned: 200,
        coinsTotalSpent: 50,
        coinsTotalExpired: 0,
        coinsNextExpiryAt: null,
        coinEntries: Array.from({ length: 20 }, (_, i) => makeEntry(i + 1)),
        coinEntriesHasMore: true,
        piecesOwned: 4,
        orders: [],
        ordersTotal: 0,
      },
    } as unknown;
    loadMoreRealAccountCoinEntries.mockResolvedValue(
      [21, 22, 23, 24, 25].map(makeEntry),
    );
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Coins" }));
    expect(
      screen.getByRole("link", { name: /Ver a carteira completa/ }),
    ).toHaveAttribute("href", "/moedas");
    fireEvent.click(
      screen.getByRole("button", { name: "Ver mais movimentações" }),
    );
    expect(await screen.findByText("Movimento 25")).toBeInTheDocument();
    expect(loadMoreRealAccountCoinEntries).toHaveBeenCalledWith(20);
    expect(
      screen.queryByRole("button", { name: "Ver mais movimentações" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the wallet link and paging out of the example (L5)", () => {
    renderAccount();
    fireEvent.click(screen.getByRole("tab", { name: "Coins" }));
    expect(
      screen.queryByRole("link", { name: /Ver a carteira completa/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Ver mais movimentações" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Pedidos e produção" }));
    expect(
      screen.queryByRole("button", { name: "Ver mais pedidos" }),
    ).not.toBeInTheDocument();
  });

});
