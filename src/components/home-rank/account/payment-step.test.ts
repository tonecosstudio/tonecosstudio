import { describe, expect, it } from "vitest";
import type { CustomerCatalogQuote } from "@/services/customer/catalog-quote-service";
import { paymentStep } from "./payment-step";

const quote = (data: Partial<CustomerCatalogQuote>) =>
  ({
    status: "answered",
    quotedAmount: 420,
    depositAmount: 50,
    remainingAmount: 370,
    isPreorder: true,
    paymentStatus: "pending",
    paymentLink: null,
    pixKey: "chave",
    paymentLinkSentAt: "2026-12-01T00:00:00Z",
    finalPaymentNotifiedAt: null,
    readyForFinalPayment: false,
    paymentVoucherPath: null,
    paymentVoucherRejectionReason: null,
    commercialOfferSnapshot: null,
    commercialShippingAmountBrl: null,
    ...data,
  }) as CustomerCatalogQuote;

describe("paymentStep", () => {
  it("cobra a entrada na pré-venda", () => {
    expect(paymentStep(quote({}))).toMatchObject({
      type: "deposit",
      amount: 50,
      ready: true,
      canSendProof: true,
    });
  });
  it("não cobra nada enquanto o comprovante está em análise", () => {
    expect(paymentStep(quote({ paymentStatus: "under_review" }))).toMatchObject(
      { ready: false, canSendProof: false },
    );
  });
  it("só libera o saldo com instruções enviadas depois do aviso", () => {
    const base = {
      paymentStatus: "deposit_paid",
      readyForFinalPayment: true,
      finalPaymentNotifiedAt: "2026-12-10T00:00:00Z",
    };
    expect(paymentStep(quote(base)).ready).toBe(false);
    expect(
      paymentStep(
        quote({ ...base, paymentLinkSentAt: "2026-12-11T00:00:00Z" }),
      ),
    ).toMatchObject({
      type: "final",
      amount: 370,
      canSendProof: true,
    });
  });
  it("sem entrada, cobra o que resta do orçamento", () => {
    expect(
      paymentStep(quote({ isPreorder: false, remainingAmount: 400 })),
    ).toMatchObject({ type: "full", amount: 400 });
  });
  it("ignora link que não é https", () => {
    expect(
      paymentStep(quote({ pixKey: null, paymentLink: "javascript:alert(1)" }))
        .ready,
    ).toBe(false);
  });
  it("só pedido extra sem cobrança enviada pode ser cancelado", () => {
    expect(paymentStep(quote({})).canCancel).toBe(false);
    const offer = {
      coinsApplied: 0,
      itemPriceBrl: 420,
    } as CustomerCatalogQuote["commercialOfferSnapshot"];
    expect(
      paymentStep(
        quote({ commercialOfferSnapshot: offer, paymentLinkSentAt: null }),
      ).canCancel,
    ).toBe(true);
    expect(
      paymentStep(quote({ commercialOfferSnapshot: offer })).canCancel,
    ).toBe(false);
  });
});
