/**
 * Stripe Checkout for catalog quotes (deposit, final balance, full payment).
 *
 * Behind VITE_STRIPE_PAYMENTS_ENABLED: with the flag off, nothing in the UI
 * renders and this service refuses to run. The browser sends only the quote
 * id and the payment type -- the amount is always derived server-side from
 * the quote (stripe-create-checkout Edge Function) and re-validated when
 * the Stripe webhook registers the payment. Confirmation is the webhook;
 * returning from the hosted checkout page never marks anything paid.
 */

import { assertTonecosQuotesEnabled } from "@/config/tonecos-commercial-authority";
import { callAuthenticatedEdgeFunction } from "@/services/supabase/edge-function-client";
import type { CustomerCatalogQuote } from "@/services/customer/catalog-quote-service";

export type StripeQuotePaymentType = "deposit" | "final" | "full";

export function isStripePaymentsEnabled(): boolean {
  return import.meta.env.VITE_STRIPE_PAYMENTS_ENABLED === "true";
}

export interface StripePaymentDue {
  paymentType: StripeQuotePaymentType;
  amount: number;
}

/**
 * Which Stripe payment, if any, is due for a quote right now. Mirrors the
 * page's own payment state and the server-side eligibility rules; the Edge
 * Function and the register RPC re-check everything, so this only decides
 * whether the button appears.
 */
export function stripePaymentDueForQuote(
  quote: Pick<
    CustomerCatalogQuote,
    | "status"
    | "isPreorder"
    | "paymentStatus"
    | "readyForFinalPayment"
    | "quotedAmount"
    | "depositAmount"
    | "remainingAmount"
  >,
): StripePaymentDue | null {
  if (quote.status !== "answered") return null;
  const paymentStatus = quote.paymentStatus ?? "pending";

  if (quote.isPreorder) {
    if (paymentStatus === "pending") {
      if (
        quote.depositAmount === null ||
        quote.quotedAmount === null ||
        quote.depositAmount <= 0 ||
        quote.quotedAmount <= quote.depositAmount
      ) {
        return null;
      }
      return { paymentType: "deposit", amount: quote.depositAmount };
    }
    if (paymentStatus === "deposit_paid" && quote.readyForFinalPayment) {
      if (quote.remainingAmount === null || quote.remainingAmount <= 0) {
        return null;
      }
      return { paymentType: "final", amount: quote.remainingAmount };
    }
    return null;
  }

  if (paymentStatus !== "pending") return null;
  const due = quote.remainingAmount ?? quote.quotedAmount;
  if (due === null || due <= 0) return null;
  return { paymentType: "full", amount: due };
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Creates (or reuses) a hosted Checkout session and returns its URL. */
export async function createStripeCheckoutSession(input: {
  quoteId: string;
  paymentType: StripeQuotePaymentType;
}): Promise<string> {
  assertTonecosQuotesEnabled();
  if (!isStripePaymentsEnabled()) {
    throw new Error("stripe_payments_disabled");
  }
  if (
    typeof input.quoteId !== "string" ||
    !uuidPattern.test(input.quoteId) ||
    !["deposit", "final", "full"].includes(input.paymentType)
  ) {
    throw new Error("stripe_checkout_input_invalid");
  }

  let data: unknown;
  try {
    data = await callAuthenticatedEdgeFunction<
      { url?: unknown } | null,
      { quoteId: string; paymentType: StripeQuotePaymentType }
    >(
      "stripe-create-checkout",
      { quoteId: input.quoteId, paymentType: input.paymentType },
      "stripe_checkout_unavailable",
    );
  } catch {
    // Closed error contract: any transport or Edge failure surfaces to the
    // caller as the same code, exactly as the direct invoke did.
    throw new Error("stripe_checkout_unavailable");
  }
  const url =
    data && typeof data === "object" && "url" in data
      ? (data as { url: unknown }).url
      : null;
  if (typeof url !== "string" || !url.startsWith("https://checkout.stripe.com/")) {
    throw new Error("stripe_checkout_response_invalid");
  }
  return url;
}
