import { useState } from "react";
import {
  createStripeCheckoutSession,
  isStripePaymentsEnabled,
  type StripeQuotePaymentType,
} from "@/services/payments/stripe-checkout-service";
import { commercialQuoteErrorText } from "@/pages/commercial/commercial-quote-error-text";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const actionClass =
  "inline-flex min-h-11 items-center justify-center rounded-sm border border-[hsl(var(--gold-accent))] bg-[hsl(var(--gold-accent))] px-5 py-2 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";

const LABELS: Record<StripeQuotePaymentType, string> = {
  deposit: "Pagar entrada com Pix ou cartão",
  final: "Pagar saldo com Pix ou cartão",
  full: "Pagar com Pix ou cartão",
};

/**
 * Hosted Stripe Checkout entry point for a quote payment. Renders nothing
 * while VITE_STRIPE_PAYMENTS_ENABLED is off. The amount shown is the
 * client-side mirror only -- the Edge Function derives the charged amount
 * from the quote on the server, and the webhook confirms the payment.
 */
export function StripeCheckoutButton({
  quoteId,
  paymentType,
  amount,
}: {
  quoteId: string;
  paymentType: StripeQuotePaymentType;
  amount: number;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!isStripePaymentsEnabled()) return null;

  async function startCheckout() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const url = await createStripeCheckoutSession({ quoteId, paymentType });
      window.location.assign(url);
    } catch (cause) {
      setError(commercialQuoteErrorText(cause));
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
      <button
        type="button"
        className={actionClass}
        disabled={busy}
        onClick={() => void startCheckout()}
      >
        {busy
          ? "Abrindo o pagamento..."
          : `${LABELS[paymentType]} · ${brl.format(amount)}`}
      </button>
      <p className="text-xs text-white/50">
        Você será levado à página segura da Stripe. A confirmação aparece aqui
        assim que o pagamento for aprovado.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
