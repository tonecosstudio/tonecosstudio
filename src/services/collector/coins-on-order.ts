import { supabase } from "@/integrations/supabase/client";
import type { CustomerCatalogQuote } from "@/services/customer/catalog-quote-service";

/** Chave do banco que liga o uso de Coins nos pedidos. Ausente = ainda não disponível. */
export const COINS_ON_ORDERS_KEY = "coins_quotes_enabled";

export async function loadCoinsOnOrders(): Promise<boolean | null> {
  const { data, error } = await supabase
    .from("system_settings")
    .select("value")
    .eq("key", COINS_ON_ORDERS_KEY)
    .maybeSingle();
  if (error) throw error;
  return data ? data.value === "true" : null;
}

export type CoinsOnOrder = {
  /** Valor que ainda pode receber desconto, sem os Coins. */
  due: number;
  max: number;
  /** O pedido está no momento de usar Coins. */
  open: boolean;
  /** Quando vai dar para usar; `null` se já dá ou se não se aplica. */
  later: boolean;
};

/**
 * Espelho de `apply_tonecos_coins_to_quote`, só para mostrar o limite antes do
 * clique. Quem decide é o banco. A entrada é sempre em dinheiro, e sempre sobra
 * pelo menos R$ 1 para o pagamento final.
 */
export function coinsOnOrder(
  quote: Pick<
    CustomerCatalogQuote,
    | "status"
    | "isPreorder"
    | "paymentStatus"
    | "quotedAmount"
    | "depositAmount"
    | "commercialOfferSnapshot"
  >,
  balance: number,
  capPercent: number,
): CoinsOnOrder {
  const status = quote.paymentStatus ?? "pending";
  const total = quote.quotedAmount ?? 0;
  const eligible =
    quote.status === "answered" &&
    quote.commercialOfferSnapshot === null &&
    total > 0;
  const due = total - (quote.isPreorder ? (quote.depositAmount ?? 0) : 0);
  const cap = Math.floor((total * capPercent) / 100);
  return {
    due,
    max: Math.max(0, Math.min(Math.floor(balance), cap, Math.ceil(due) - 1)),
    open:
      eligible && status === (quote.isPreorder ? "deposit_paid" : "pending"),
    later: eligible && quote.isPreorder && status === "pending",
  };
}
