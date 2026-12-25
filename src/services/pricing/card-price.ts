import { supabase } from "@/integrations/supabase/client";
import { log } from "@/lib/logger";

/**
 * Cartão: quanto a operadora cobra em cada número de parcelas. Os preços da
 * loja são no Pix; no cartão o cliente paga a taxa, e a Tonart recebe o mesmo.
 * Fica inteiro em uma chave de `system_settings`, para nunca valer pela metade.
 */
export const CARD_RULES_KEY = "card_installment_rates";
export const MAX_INSTALLMENTS = 12;

export type CardRules = {
  /** Mostrar as opções de cartão para o cliente. */
  visible: boolean;
  /** Valor fixo por venda, em reais. */
  fixed: number;
  /** Taxa total em %, por número de parcelas. Parcela sem taxa não é oferecida. */
  rates: Record<number, number>;
};
export const EMPTY_CARD_RULES: CardRules = {
  visible: false,
  fixed: 0,
  rates: {},
};

/** Pontos de partida, para o admin conferir na conta dele antes de usar. */
export const CARD_PRESETS: ReadonlyArray<{
  name: string;
  note: string;
  fixed: number;
  rates: Record<number, number>;
}> = [
  {
    name: "Mercado Pago",
    note: "Parcela no Brasil. Taxas para receber na hora, com base na tabela do painel antigo e em taxas publicadas em dezembro de 2026.",
    fixed: 0,
    rates: {
      1: 4.98,
      2: 7.51,
      6: 14.94,
      10: 19.91,
      12: 22.26,
    },
  },
  {
    name: "Stripe",
    note: "Só cartão à vista: a Stripe não oferece parcelamento no Brasil. Taxa do site dela em dezembro de 2026.",
    fixed: 0.39,
    rates: { 1: 3.99 },
  },
];

export function cardRulesProblem(rules: CardRules): string | null {
  const rates = Object.entries(rules.rates);
  if (!Number.isFinite(rules.fixed) || rules.fixed < 0 || rules.fixed > 100)
    return "Confira o valor fixo por venda.";
  if (
    rates.some(
      ([count, rate]) =>
        !Number.isInteger(Number(count)) ||
        Number(count) < 1 ||
        Number(count) > MAX_INSTALLMENTS ||
        !Number.isFinite(rate) ||
        rate < 0 ||
        rate >= 60,
    )
  )
    return "Cada taxa precisa ficar entre 0% e 60%.";
  if (rules.visible && rates.length === 0)
    return "Preencha pelo menos uma taxa antes de mostrar o cartão no site.";
  return null;
}

/** `null` quando não há regra ou ela está inválida: nesse caso o site só mostra Pix. */
export function parseCardRules(
  raw: string | null | undefined,
): CardRules | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as {
      visible?: unknown;
      fixed?: unknown;
      rates?: unknown;
    };
    if (
      typeof data.visible !== "boolean" ||
      typeof data.fixed !== "number" ||
      !data.rates ||
      typeof data.rates !== "object" ||
      Array.isArray(data.rates)
    )
      return null;
    const rules: CardRules = {
      visible: data.visible,
      fixed: data.fixed,
      rates: data.rates as Record<number, number>,
    };
    return Object.values(rules.rates).every(
      (rate) => typeof rate === "number",
    ) && cardRulesProblem(rules) === null
      ? rules
      : null;
  } catch {
    return null;
  }
}

export type CardOption = {
  installments: number;
  installment: number;
  /** Quanto o cliente paga no fim. */
  total: number;
  /** Quanto fica com a operadora. */
  fee: number;
  /** Quanto a Tonart recebe. */
  net: number;
};
const cents = (value: number) => Math.round(value * 100) / 100;

/** `payer`: quem arca com a taxa. A parcela arredonda para cima, para nunca faltar. */
export function cardOptions(
  price: number,
  rules: CardRules,
  payer: "customer" | "store" = "customer",
): CardOption[] {
  if (!Number.isFinite(price) || price <= 0) return [];
  return Object.entries(rules.rates)
    .map(([count, rate]) => ({ count: Number(count), rate }))
    .sort((a, b) => a.count - b.count)
    .map(({ count, rate }) => {
      const charged =
        payer === "customer" ? (price + rules.fixed) / (1 - rate / 100) : price;
      const installment = Math.ceil((charged / count) * 100 - 1e-6) / 100;
      const total = payer === "customer" ? cents(installment * count) : price;
      const fee = cents((total * rate) / 100 + rules.fixed);
      return {
        installments: count,
        installment,
        total,
        fee,
        net: cents(total - fee),
      };
    });
}

export async function fetchCardRules(): Promise<CardRules | null> {
  const { data, error } = await supabase
    .from("system_settings")
    .select("value")
    .eq("key", CARD_RULES_KEY)
    .maybeSingle();
  if (error) {
    log.warn("Taxas do cartão: leitura falhou, mostrando só o Pix", {
      error: error.message,
    });
    return null;
  }
  return parseCardRules(data?.value);
}
