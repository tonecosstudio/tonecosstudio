import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PUBLIC_ROUTES } from "@/config/routes";
import PublicCatalogContact from "./PublicCatalogContact";

vi.mock("@/config/constants", () => ({
  CONTACT: {
    CONTACT_EMAIL: "atendimento@example.com",
    INSTAGRAM_URL: "https://www.instagram.com/tonecosstudios/",
    DIRECT_URL: "https://ig.me/m/tonecosstudios",
  },
}));
vi.mock("@/components/layouts/Page", () => ({
  Page: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/components/arcade/ArcadeLayout", () => ({
  ArcadeHero: ({ title }: { title: string }) => <h1>{title}</h1>,
  ArcadeCard: ({ children }: { children: ReactNode }) => (
    <article>{children}</article>
  ),
  ArcadeSectionTitle: ({ children }: { children: ReactNode }) => (
    <h2>{children}</h2>
  ),
  ArcadeCTA: ({
    primaryAction,
  }: {
    primaryAction: { label: string; href: string };
  }) => <a href={primaryAction.href}>{primaryAction.label}</a>,
}));

const pricingMocks = vi.hoisted(() => ({
  fetchPricingSettings: vi.fn(),
}));
vi.mock("@/services/pricing/pricing-settings-service", () => ({
  fetchPricingSettings: pricingMocks.fetchPricingSettings,
  formatCurrency: (value: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value),
}));

function mount(path = "/contato") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <PublicCatalogContact />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "true");
  vi.stubEnv("VITE_PREVIEW_READ_ONLY", "false");
  vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "false");
});

afterEach(() => vi.unstubAllEnvs());

describe("TONART catalog contact commercial flag", () => {
  it("shows the quote path when PUBLIC_CATALOG_MVP is the literal string false", () => {
    mount();
    const actions = screen.getAllByRole("link", {
      name: "SOLICITAR ORÇAMENTO",
    });
    expect(actions).toHaveLength(2);
    for (const action of actions) {
      expect(action).toHaveAttribute("href", PUBLIC_ROUTES.quoteRequest);
    }
    expect(
      screen.getByText(/Nenhum pagamento é realizado nesta etapa/),
    ).toBeInTheDocument();
  });

  it("shows the official Instagram channels alongside the quote path", () => {
    mount();
    expect(
      screen.getByRole("link", { name: "CHAMAR NO INSTAGRAM" }),
    ).toHaveAttribute("href", "https://ig.me/m/tonecosstudios");
    expect(
      screen.getByRole("link", { name: "@tonecosstudios" }),
    ).toHaveAttribute(
      "href",
      "https://www.instagram.com/tonecosstudios/",
    );
  });

  it("keeps the quote CTA closed in a read-only preview", () => {
    vi.stubEnv("VITE_PREVIEW_READ_ONLY", "true");
    mount();
    expect(
      screen.queryByRole("link", { name: "SOLICITAR ORÇAMENTO" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "VER MODELOS" })).toHaveAttribute(
      "href",
      PUBLIC_ROUTES.catalogModels,
    );
  });

  it("keeps the quote CTA closed in public-catalog-only mode", () => {
    vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "true");
    mount();
    expect(
      screen.queryByRole("link", { name: "SOLICITAR ORÇAMENTO" }),
    ).not.toBeInTheDocument();
  });

  it.each(["pre-venda", "coins"])(
    "ignores the %s deep link in public-catalog-only mode",
    (topic) => {
      vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "true");
      vi.stubEnv("VITE_TONART_PREORDER_ENTRY_PUBLICLY_VISIBLE", "true");
      vi.stubEnv("VITE_TONART_COINS_PUBLICLY_VISIBLE", "true");
      mount("/contato?assunto=" + topic);
      expect(
        screen.getByRole("heading", { name: "CONTATO" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/pré-venda|coins|entrada escalonada|carteira/i),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "ENVIAR E-MAIL" }),
      ).toHaveAttribute("href", "mailto:atendimento@example.com");
    },
  );

  it("shows the tiered entry from pricing settings on the pre-venda deep link", async () => {
    vi.stubEnv("VITE_TONART_PREORDER_ENTRY_PUBLICLY_VISIBLE", "true");
    pricingMocks.fetchPricingSettings.mockResolvedValue({
      depositTiers: {
        tier1MaxPrice: 500,
        tier1Amount: 50,
        tier2MaxPrice: 1500,
        tier2Amount: 100,
        tier3Amount: 200,
      },
    });
    mount("/contato?assunto=pre-venda");
    expect(
      await screen.findByText(/Entrada escalonada e só via Pix/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/A entrada é abatida integralmente/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/R\$50 NO PEDIDO/)).not.toBeInTheDocument();
  });

  it("falls back to generic entry text when pricing settings fail", async () => {
    vi.stubEnv("VITE_TONART_PREORDER_ENTRY_PUBLICLY_VISIBLE", "true");
    pricingMocks.fetchPricingSettings.mockRejectedValue(new Error("offline"));
    mount("/contato?assunto=pre-venda");
    expect(
      await screen.findByText(
        /Entrada escalonada conforme o valor da peça, só via Pix/,
      ),
    ).toBeInTheDocument();
  });
});
