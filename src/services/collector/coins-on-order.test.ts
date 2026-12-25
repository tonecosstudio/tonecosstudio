import { describe, expect, it } from "vitest";
import { coinsOnOrder } from "./coins-on-order";

const quote = (data: object = {}) =>
  ({
    status: "answered",
    isPreorder: true,
    paymentStatus: "deposit_paid",
    quotedAmount: 300,
    depositAmount: 50,
    commercialOfferSnapshot: null,
    ...data,
  }) as Parameters<typeof coinsOnOrder>[0];

describe("coinsOnOrder", () => {
  it("limita pelo teto do total, não do restante", () => {
    expect(coinsOnOrder(quote(), 500, 40)).toEqual({
      due: 250,
      max: 120,
      open: true,
      later: false,
    });
  });
  it("limita pelo saldo", () =>
    expect(coinsOnOrder(quote(), 12.9, 40).max).toBe(12));
  it("sempre deixa valor em dinheiro", () => {
    expect(coinsOnOrder(quote({ quotedAmount: 60 }), 500, 40).max).toBe(9);
    expect(coinsOnOrder(quote({ quotedAmount: 60.5 }), 500, 40).max).toBe(10);
  });
  it("na pré-venda espera a entrada", () => {
    expect(
      coinsOnOrder(quote({ paymentStatus: "pending" }), 500, 40),
    ).toMatchObject({ open: false, later: true });
  });
  it("no pagamento único já vale", () => {
    expect(
      coinsOnOrder(
        quote({ isPreorder: false, paymentStatus: null, depositAmount: null }),
        500,
        40,
      ),
    ).toMatchObject({ open: true, max: 120 });
  });
  it("não vale em conferência, encerrado ou compra direta", () => {
    for (const data of [
      { paymentStatus: "under_review" },
      { status: "archived" },
      { commercialOfferSnapshot: {} },
    ])
      expect(coinsOnOrder(quote(data), 500, 40).open).toBe(false);
  });
});
