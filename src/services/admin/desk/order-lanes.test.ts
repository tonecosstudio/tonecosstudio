import { describe, expect, it } from "vitest";
import {
  chargeOf,
  discounted,
  laneOf,
  paidOf,
  noticeFor,
  parseMoney,
  whatsappLink,
  type DeskOrder,
} from "./order-lanes";

const order = (data: Partial<DeskOrder>) =>
  ({
    status: "answered",
    isPreorder: true,
    total: 420,
    deposit: 50,
    remaining: 370,
    coinsUsed: 0,
    paymentStatus: "pending",
    readyForFinal: false,
    voucher: null,
    stage: null,
    ...data,
  }) as DeskOrder;

describe("caminho do pedido", () => {
  it("anda da resposta à entrega na pré-venda", () => {
    expect(laneOf(order({ status: "pending" }))).toBe("answer");
    expect(laneOf(order({}))).toBe("payment");
    expect(laneOf(order({ paymentStatus: "under_review" }))).toBe("review");
    expect(
      laneOf(order({ paymentStatus: "deposit_paid", stage: "painting" })),
    ).toBe("production");
    expect(
      laneOf(order({ paymentStatus: "deposit_paid", readyForFinal: true })),
    ).toBe("balance");
    expect(
      laneOf(order({ paymentStatus: "fully_paid", stage: "packaging" })),
    ).toBe("ship");
    expect(
      laneOf(order({ paymentStatus: "fully_paid", stage: "delivered" })),
    ).toBe("done");
    expect(
      laneOf(order({ paymentStatus: "fully_paid", stage: "shipped" })),
    ).toBe("transit");
    expect(laneOf(order({ status: "archived", stage: "delivered" }))).toBe(
      "closed",
    );
  });
  it("pagamento integral entra em produção antes do envio", () => {
    expect(
      laneOf(
        order({
          isPreorder: false,
          paymentStatus: "fully_paid",
          stage: "printing",
        }),
      ),
    ).toBe("production");
    expect(
      laneOf(
        order({
          isPreorder: false,
          paymentStatus: "fully_paid",
          stage: "ready_to_ship",
        }),
      ),
    ).toBe("ship");
  });
  it("cobra o valor certo em cada momento", () => {
    expect(chargeOf(order({}))).toEqual({ type: "deposit", amount: 50 });
    expect(chargeOf(order({ readyForFinal: true }))).toEqual({
      type: "final",
      amount: 370,
    });
    expect(chargeOf(order({ isPreorder: false, remaining: null }))).toEqual({
      type: "full",
      amount: 420,
    });
  });
  it("soma só o que já entrou", () => {
    expect(paidOf(order({}))).toBe(0);
    expect(paidOf(order({ paymentStatus: "deposit_paid" }))).toBe(50);
    expect(
      paidOf(
        order({
          paymentStatus: "under_review",
          voucher: { type: "deposit", path: null },
        }),
      ),
    ).toBe(0);
    expect(
      paidOf(
        order({
          paymentStatus: "under_review",
          voucher: { type: "final", path: null },
        }),
      ),
    ).toBe(50);
    expect(paidOf(order({ paymentStatus: "fully_paid" }))).toBe(420);
    // Devolução parcial sai do recebido; total zera e tira o pedido do quadro.
    expect(paidOf(order({ paymentStatus: "fully_paid", refunded: 20 }))).toBe(
      400,
    );
    const back = order({ status: "archived", paymentStatus: "refunded" });
    expect(paidOf(back)).toBe(0);
    expect(laneOf(back)).toBe("closed");
  });
});
describe("parseMoney", () => {
  it("lê os formatos usados no Brasil sem errar milhar", () => {
    expect(
      ["1.234,56", "1234,5", "R$ 420", "99.90", "1.500"].map(parseMoney),
    ).toEqual([1234.56, 1234.5, 420, 99.9, 1500]);
  });
  it("recusa o que é ambíguo", () => {
    expect(["", "abc", "1,234.56", "-5", "12.34.56"].map(parseMoney)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });
  it("aplica desconto com centavos", () =>
    expect(discounted(99.99, 15)).toBe(84.99));
});
describe("aviso no WhatsApp", () => {
  it("cobra a entrada só quando ela existe e completa o DDI", () => {
    const base = { customerName: "Marina Oliveira", title: "Kratos" };
    expect(noticeFor(order(base), "LINK")).toBe(
      "Oi, Marina! Aqui é da TONART Studio: o orçamento de Kratos está pronto: R$ 420,00. Para reservar, a entrada é de R$ 50,00. Está tudo na sua conta: LINK",
    );
    expect(
      noticeFor(order({ ...base, isPreorder: false }), "LINK"),
    ).not.toContain("entrada");
    expect(whatsappLink("(11) 90000-0000", "oi")).toBe(
      "https://wa.me/5511900000000?text=oi",
    );
    expect(whatsappLink("5511900000000", "oi")).toBe(
      "https://wa.me/5511900000000?text=oi",
    );
  });
});
