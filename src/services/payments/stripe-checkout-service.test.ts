import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: vi.fn(),
    },
  },
}));

vi.mock("@/config/tonecos-commercial-authority", () => ({
  assertTonecosQuotesEnabled: vi.fn(),
}));

import { supabase } from "@/integrations/supabase/client";
import {
  createStripeCheckoutSession,
  isStripePaymentsEnabled,
  stripePaymentDueForQuote,
} from "./stripe-checkout-service";

const invoke = supabase.functions.invoke as unknown as ReturnType<typeof vi.fn>;

const QUOTE_ID = "123e4567-e89b-12d3-a456-426614174000";

function quote(overrides: Record<string, unknown> = {}) {
  return {
    status: "answered",
    isPreorder: true,
    paymentStatus: "pending",
    readyForFinalPayment: false,
    quotedAmount: 800,
    depositAmount: 100,
    remainingAmount: 700,
    ...overrides,
  } as Parameters<typeof stripePaymentDueForQuote>[0];
}

describe("isStripePaymentsEnabled", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  it("is off by default", () => {
    expect(isStripePaymentsEnabled()).toBe(false);
  });

  it("is on only for the exact value 'true'", () => {
    vi.stubEnv("VITE_STRIPE_PAYMENTS_ENABLED", "true");
    expect(isStripePaymentsEnabled()).toBe(true);
    vi.stubEnv("VITE_STRIPE_PAYMENTS_ENABLED", "1");
    expect(isStripePaymentsEnabled()).toBe(false);
  });
});

describe("stripePaymentDueForQuote", () => {
  it("offers the deposit for a pending priced preorder", () => {
    expect(stripePaymentDueForQuote(quote())).toEqual({
      paymentType: "deposit",
      amount: 100,
    });
  });

  it("offers the final balance only after release", () => {
    expect(
      stripePaymentDueForQuote(
        quote({ paymentStatus: "deposit_paid", readyForFinalPayment: false }),
      ),
    ).toBeNull();
    expect(
      stripePaymentDueForQuote(
        quote({ paymentStatus: "deposit_paid", readyForFinalPayment: true }),
      ),
    ).toEqual({ paymentType: "final", amount: 700 });
  });

  it("offers full payment for a non-preorder pending quote", () => {
    expect(
      stripePaymentDueForQuote(
        quote({ isPreorder: false, remainingAmount: null, quotedAmount: 350 }),
      ),
    ).toEqual({ paymentType: "full", amount: 350 });
  });

  it("offers nothing when not payable", () => {
    expect(stripePaymentDueForQuote(quote({ status: "pending" }))).toBeNull();
    expect(
      stripePaymentDueForQuote(quote({ paymentStatus: "under_review" })),
    ).toBeNull();
    expect(
      stripePaymentDueForQuote(quote({ paymentStatus: "fully_paid" })),
    ).toBeNull();
    expect(stripePaymentDueForQuote(quote({ depositAmount: null }))).toBeNull();
    expect(
      stripePaymentDueForQuote(quote({ quotedAmount: 100, depositAmount: 100 })),
    ).toBeNull();
  });
});

describe("createStripeCheckoutSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("VITE_STRIPE_PAYMENTS_ENABLED", "true");
  });

  it("refuses to run while the flag is off", async () => {
    vi.stubEnv("VITE_STRIPE_PAYMENTS_ENABLED", "false");
    await expect(
      createStripeCheckoutSession({ quoteId: QUOTE_ID, paymentType: "deposit" }),
    ).rejects.toThrow("stripe_payments_disabled");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("rejects a malformed quote id before calling the Edge Function", async () => {
    await expect(
      createStripeCheckoutSession({ quoteId: "not-a-uuid", paymentType: "deposit" }),
    ).rejects.toThrow("stripe_checkout_input_invalid");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("sends only quote id and payment type, and returns the hosted URL", async () => {
    invoke.mockResolvedValue({
      data: { url: "https://checkout.stripe.com/c/pay/cs_test_123" },
      error: null,
    });
    const url = await createStripeCheckoutSession({
      quoteId: QUOTE_ID,
      paymentType: "deposit",
    });
    expect(url).toBe("https://checkout.stripe.com/c/pay/cs_test_123");
    expect(invoke).toHaveBeenCalledWith("stripe-create-checkout", {
      body: { quoteId: QUOTE_ID, paymentType: "deposit" },
    });
  });

  it("maps an Edge error to a closed error code", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("boom") });
    await expect(
      createStripeCheckoutSession({ quoteId: QUOTE_ID, paymentType: "final" }),
    ).rejects.toThrow("stripe_checkout_unavailable");
  });

  it("refuses a non-Stripe URL in the response", async () => {
    invoke.mockResolvedValue({
      data: { url: "https://example.com/phish" },
      error: null,
    });
    await expect(
      createStripeCheckoutSession({ quoteId: QUOTE_ID, paymentType: "full" }),
    ).rejects.toThrow("stripe_checkout_response_invalid");
  });
});
