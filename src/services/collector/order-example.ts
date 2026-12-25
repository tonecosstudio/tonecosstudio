import type { RealTonecosAccountOrder } from "@/services/account/tonart-real-account";
import { exampleCoinsUsed } from "./account-example";
import type { CustomerCatalogQuote } from "@/services/customer/catalog-quote-service";
import type { CatalogQuoteEvent } from "@/services/quotes/catalog-quote-history-service";

/** Detalhe fictício de um pedido da conta de exemplo (só no ambiente local). */
export function exampleOrderDetail(order: RealTonecosAccountOrder): {
  quote: CustomerCatalogQuote;
  events: CatalogQuoteEvent[];
} {
  const after = (days: number) =>
    new Date(Date.parse(order.createdAt) + days * 86_400_000).toISOString();
  const event = (
    id: number,
    days: number,
    data: Partial<CatalogQuoteEvent>,
  ): CatalogQuoteEvent => ({
    id,
    quoteId: order.id,
    type: "status_changed",
    fromStatus: "pending",
    toStatus: "reviewing",
    amount: null,
    responseText: null,
    createdAt: after(days),
    ...data,
  });
  const message =
    "Oi, Marina! Conseguimos fazer na escala 1/6, com base e pintura completa. Prazo de 45 dias depois da entrada.";
  return {
    quote: {
      id: order.id,
      status: order.status ?? "answered",
      createdAt: order.createdAt,
      deadline: null,
      notes: "Quero a base com pedras, igual à foto.",
      items: [],
      quotedAmount: order.quotedAmount,
      listAmount: null,
      discountPercent: 0,
      discountAmount: 0,
      responseMessage: message,
      whatsapp: null,
      postalCode: "01401000",
      scale: "1/6",
      finishing: "pintado",
      isPreorder: true,
      depositAmount: order.depositAmount,
      remainingAmount: order.remainingAmount,
      paymentStatus: order.paymentStatus,
      paymentLink: null,
      pixKey: "chave-de-exemplo@tonart.local",
      paymentInstructions:
        "Confira o nome do recebedor antes de confirmar o Pix.",
      paymentLinkSentAt: after(1),
      finalPaymentNotifiedAt: null,
      readyForFinalPayment: false,
      paymentVoucherPath: null,
      paymentVoucherType: null,
      paymentVoucherRejectionReason: null,
      coinAmountApplied: exampleCoinsUsed(order.id),
      commercialOfferSnapshot: null,
      commercialShippingAmountBrl: null,
    },
    events: [
      event(1, 0, { type: "submitted", fromStatus: null, toStatus: "pending" }),
      event(2, 0.2, {}),
      event(3, 1, {
        type: "answered",
        fromStatus: "reviewing",
        toStatus: "answered",
        amount: order.quotedAmount,
        responseText: message,
      }),
    ],
  };
}
