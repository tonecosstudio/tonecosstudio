import { assertTonecosCommercialEnabled } from "@/config/tonecos-commercial-authority";
import { supabase } from "@/integrations/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/tonecos-mvp.types";
import { decimalToHundredths } from "@/services/commercial/tonart-commerce-rules";
import { isTonecosLocalPreviewEnabled } from "@/services/customer/tonecos-account-service";
import { requireAuthenticatedUserId } from "@/services/auth/current-user";

const tonecos = supabase as unknown as SupabaseClient<Database>;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;


type TonartExtraOrderCancellation = {
  quoteId: string;
  coinsReversed: number;
  balance: number;
  idempotent: boolean;
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("tonart_extra_order_response_invalid");
  }
  return value as Record<string, unknown>;
}

function readHundredths(value: unknown, allowZero = false): number {
  let amountHundredths: number;
  try {
    amountHundredths = decimalToHundredths(
      typeof value === "string" || typeof value === "number" ? value : "",
    );
  } catch {
    throw new Error("tonart_extra_order_response_invalid");
  }
  if (
    amountHundredths < (allowZero ? 0 : 1) ||
    amountHundredths > 9_999_999_999
  ) {
    throw new Error("tonart_extra_order_response_invalid");
  }
  return amountHundredths;
}



/** Cancels a pending extra order and reverses its Coins reservation atomically. */
export async function cancelTonartExtraOrder(
  quoteId: string,
): Promise<TonartExtraOrderCancellation> {
  assertTonecosCommercialEnabled();
  if (isTonecosLocalPreviewEnabled()) {
    throw new Error("tonart_local_preview_read_only");
  }
  if (!uuidPattern.test(quoteId)) {
    throw new Error("tonart_extra_order_input_invalid");
  }
  await requireAuthenticatedUserId();
  const { data, error } = await tonecos.rpc(
    "cancel_tonart_extra_order_for_current_user",
    { p_quote_id: quoteId.toLowerCase() },
  );
  if (error) throw error;
  const result = object(data);
  const coinsReversedHundredths = readHundredths(result.coins_reversed, true);
  const balanceHundredths = readHundredths(result.balance, true);
  if (
    result.quote_id !== quoteId.toLowerCase() ||
    result.status !== "archived" ||
    result.payment_status !== "failed" ||
    typeof result.idempotent !== "boolean"
  ) {
    throw new Error("tonart_extra_order_cancellation_invalid");
  }
  return {
    quoteId: quoteId.toLowerCase(),
    coinsReversed: coinsReversedHundredths / 100,
    balance: balanceHundredths / 100,
    idempotent: result.idempotent,
  };
}
