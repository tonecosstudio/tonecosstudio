import { describe, expect, it } from "vitest";
import { cashbackBase } from "./desk-service";
import { paidOf, type DeskOrder } from "./order-lanes";

const order = {
  status: "answered",
  isPreorder: true,
  total: 420,
  deposit: 50,
  remaining: 250,
  coinsUsed: 120,
  shipping: null,
  paymentStatus: "fully_paid",
} as unknown as DeskOrder;

describe("Coins usados no pedido", () => {
  it("não contam como dinheiro recebido", () =>
    expect(paidOf(order)).toBe(300));
  it("não geram cashback de novo", () => expect(cashbackBase(order)).toBe(300));
  it("frete também fica de fora", () =>
    expect(cashbackBase({ ...order, shipping: 20 })).toBe(280));
});
