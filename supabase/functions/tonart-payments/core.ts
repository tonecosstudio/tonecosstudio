import { getServiceClient } from "../_shared/supabase.ts";

export const siteUrl = () => (Deno.env.get("SITE_URL") ?? "https://tonartstudio.com.br").replace(/\/+$/, "");

/** Erro que o site sabe explicar pelo código. */
export class PaymentError extends Error {
  constructor(code: string, readonly status = 409) {
    super(code);
  }
}

export async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getServiceClient().rpc(name, args);
  if (error) {
    if (/^(PAYMENT|CARD)_[A-Z_]+$/.test(error.message)) throw new PaymentError(error.message);
    throw new Error(`${name}: ${error.message}`);
  }
  return data as T;
}
