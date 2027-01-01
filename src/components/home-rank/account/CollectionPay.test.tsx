import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const call = vi.hoisted(() => vi.fn());
vi.mock("@/services/supabase/edge-function-client", () => ({
  callAuthenticatedEdgeFunctionData: call,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import type { MyCollection } from "@/services/collections/collections-service";
import { CollectionPay } from "./CollectionPay";

const collection = (
  plan: MyCollection["plan"],
  paid: boolean[] = [true, false, false],
) =>
  ({
    id: "s1",
    plan,
    deliveries: paid.map((value, index) => ({
      id: String(index),
      paid: value,
      status: "scheduled",
    })),
  }) as unknown as MyCollection;

beforeEach(() => vi.resetAllMocks());

describe("pagar a coleção", () => {
  it("mostra a parcela de cada meio e envia só assinatura e meio", async () => {
    call.mockRejectedValue(new Error("PAYMENT_METHOD_OFF"));
    render(
      <CollectionPay
        onChange={vi.fn()}
        subscription={collection({
          state: "due",
          recurring: true,
          installments: 3,
          left: 3,
          pix: 270,
          card: 281.63,
        })}
      />,
    );
    fireEvent.click(screen.getByText("Pix Automático"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "não está disponível",
    );
    expect(call.mock.calls[0][1]).toEqual({
      action: "pay-collection",
      subscriptionId: "s1",
      method: "pix",
    });
    expect(screen.getByText(/281,63/)).toBeTruthy();
  });
  it("cancelar pede confirmação e conta o que fica", async () => {
    call.mockResolvedValue({ removed: 2 });
    const onChange = vi.fn();
    render(
      <CollectionPay
        onChange={onChange}
        subscription={collection({
          state: "late",
          recurring: true,
          installments: 3,
          left: 2,
          method: "card",
          charged: 281.63,
        })}
      />,
    );
    expect(screen.getByText("Resolver o pagamento")).toBeTruthy();
    fireEvent.click(screen.getByText("Cancelar assinatura"));
    expect(call).not.toHaveBeenCalled();
    expect(screen.getByText(/as 2 peças/).textContent).toContain(
      "a que já pagou",
    );
    fireEvent.click(screen.getByText("Cancelar assinatura"));
    await waitFor(() => expect(onChange).toHaveBeenCalled());
  });
});
