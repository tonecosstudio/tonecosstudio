import type { CustomerCatalogQuote } from "@/services/customer/catalog-quote-service";

export type PaymentStep = {
  /** O que está sendo cobrado agora. */
  type: "deposit" | "final" | "full";
  amount: number | null;
  link: string | null;
  pixKey: string | null;
  /** Já existem instruções válidas para pagar. */
  ready: boolean;
  canSendProof: boolean;
  canCancel: boolean;
};

function safeLink(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

/** Mesmas regras da tela antiga de orçamentos (TonecosMyQuotesPage). */
export function paymentStep(quote: CustomerCatalogQuote): PaymentStep {
  const status = quote.paymentStatus ?? "pending";
  const final = status === "deposit_paid" && quote.readyForFinalPayment;
  const type = quote.isPreorder ? (final ? "final" : "deposit") : "full";
  const amount =
    type === "final"
      ? quote.remainingAmount
      : type === "deposit"
        ? quote.depositAmount
        : (quote.remainingAmount ?? quote.quotedAmount);
  const link = safeLink(quote.paymentLink);
  // As instruções do saldo só valem se foram enviadas depois do aviso final.
  const current =
    type !== "final" ||
    (Boolean(quote.finalPaymentNotifiedAt && quote.paymentLinkSentAt) &&
      Date.parse(quote.paymentLinkSentAt ?? "") >=
        Date.parse(quote.finalPaymentNotifiedAt ?? ""));
  const open = status === "pending" || final;
  const ready = Boolean(
    open && current && quote.paymentLinkSentAt && (link || quote.pixKey),
  );
  const offer = quote.commercialOfferSnapshot;
  const paidWithCoins =
    offer !== null &&
    status === "fully_paid" &&
    offer.coinsApplied >= offer.itemPriceBrl &&
    (quote.commercialShippingAmountBrl ?? 0) === 0;
  return {
    type,
    amount,
    link,
    pixKey: quote.pixKey,
    ready,
    canSendProof:
      ready &&
      quote.quotedAmount !== null &&
      quote.status === "answered" &&
      amount !== null &&
      amount > 0,
    canCancel:
      offer !== null &&
      quote.status !== "archived" &&
      (status === "pending" || paidWithCoins) &&
      !quote.paymentLinkSentAt &&
      (!quote.paymentVoucherPath ||
        Boolean(quote.paymentVoucherRejectionReason)),
  };
}
