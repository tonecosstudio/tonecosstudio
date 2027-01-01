import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const call = vi.hoisted(() => vi.fn());
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/services/supabase/edge-function-client", () => ({
  callAuthenticatedEdgeFunctionData: call,
}));
vi.mock("@/services/admin/desk/example-mode", () => ({
  isDeskExample: () => false,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

import { exampleOnlineOptions } from "@/services/payments/online-payment-service";
import { OnlinePayments } from "../admin/OnlinePayments";
import { OnlinePay, PaymentReturn } from "./OnlinePay";

beforeEach(() => vi.resetAllMocks());

describe("pagar pelo site", () => {
  it("mostra o preço no Pix e o cartão com a taxa da Stripe", () => {
    expect(exampleOnlineOptions("full", 300)).toMatchObject({
      pix: 300,
      card: 312.88,
    });
  });
  it("esconde o meio desligado e explica quando não abre", async () => {
    call.mockRejectedValue(new Error("PAYMENT_PENDING"));
    render(
      <OnlinePay
        quoteId="q1"
        example={false}
        onChange={vi.fn()}
        options={{
          test: true,
          type: "full",
          amount: 300,
          card: 312.88,
          pix: null,
        }}
      />,
    );
    expect(screen.queryByText("Pix")).toBeNull();
    expect(screen.getByText(/Modo de teste/)).toBeTruthy();
    fireEvent.click(screen.getByText("Cartão à vista"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Já existe um pagamento",
    );
    // Só pedido e meio saem do navegador; o valor é do banco.
    expect(call.mock.calls[0][1]).toEqual({
      action: "pay",
      quoteId: "q1",
      method: "card",
    });
  });
  it("não fica confirmando se o pedido já consta pago", () => {
    call.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter initialEntries={["/?pagamento=cs_live_1"]}>
        <PaymentReturn onChange={vi.fn()} paid />
      </MemoryRouter>,
    );
    expect(screen.getByRole("status").textContent).toContain("confirmado");
  });
  it("na volta confere uma vez e atualiza o pedido", async () => {
    call.mockResolvedValue({ status: "paid" });
    const onChange = vi.fn();
    render(
      <MemoryRouter
        initialEntries={["/minha-conta/pedidos/q1?pagamento=cs_test_1"]}
      >
        <PaymentReturn onChange={onChange} paid={false} />
      </MemoryRouter>,
    );
    await screen.findByText(/Pagamento confirmado/);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledTimes(1);
  });
});

describe("ligar no painel", () => {
  it("pede confirmação antes de cobrar de verdade", async () => {
    rpc.mockResolvedValue({
      data: {
        mode: "test",
        card: true,
        pix: false,
        cardRate: true,
        payments: [],
      },
      error: null,
    });
    call.mockRejectedValueOnce(new Error("PAYMENT_CONFIRM_LIVE"));
    call.mockResolvedValueOnce({ mode: "live", card: true, pix: true });
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <OnlinePayments />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByText("Conferir a conta de novo"));
    fireEvent.click(await screen.findByText("Ligar cobranças reais"));
    await waitFor(() =>
      expect(call.mock.calls.at(-1)?.[1]).toEqual({ action: "on", live: true }),
    );
  });
});
