import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const read = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ in: () => read() }) }) },
}));
vi.mock("@/services/admin/desk/example-mode", () => ({
  isDeskExample: () => false,
}));
vi.mock("@/services/collector/coins-on-order", () => ({
  COINS_ON_ORDERS_KEY: "coins_quotes_enabled",
  loadCoinsOnOrders: async () => null,
}));
vi.mock("./OnlinePayments", () => ({ OnlinePayments: () => null }));
vi.mock("./BackupCard", () => ({ BackupCard: () => null }));

import { RulesDesk } from "./RulesDesk";

const open = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RulesDesk />
    </QueryClientProvider>,
  );

describe("regras no painel", () => {
  beforeEach(() => read.mockReset());

  it("mostra o que está gravado, e o padrão só para a chave que falta", async () => {
    read.mockResolvedValue({
      data: [
        { key: "deposit_tier_1_amount", value: 77 },
        { key: "coins_cashback_base_percent", value: "3" },
      ],
      error: null,
    });
    open();
    expect(await screen.findByLabelText(/Primeira faixa: entrada/)).toHaveValue(
      77,
    );
    expect(screen.getByLabelText(/Cashback no rank E/)).toHaveValue(3);
    expect(screen.getByLabelText(/Primeira faixa: peças até/)).toHaveValue(500);
  });

  it("sem conseguir ler, avisa e não oferece Salvar com valores que não são os seus", async () => {
    read.mockResolvedValue({ data: null, error: { message: "sem rede" } });
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não deu para ler as regras gravadas",
    );
    expect(screen.queryByRole("button", { name: "Salvar" })).toBeNull();

    read.mockResolvedValue({ data: [], error: null });
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(
      await screen.findAllByRole("button", { name: "Salvar" }),
    ).toHaveLength(3);
  });
});
