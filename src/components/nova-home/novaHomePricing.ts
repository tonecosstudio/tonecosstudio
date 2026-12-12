import {
  getLocalFallbackSettings,
  type CommercialRulesSource,
} from "@/services/commercial/tonart-commercial-fallback";
import type {
  DepositTiers,
  PricingSettings,
} from "@/services/pricing/pricing-settings-service";

/**
 * Preço/entrada efetivos da Nova Home.
 *
 * O serviço de preços (`fetchPricingSettings`) falha fechado quando o
 * Supabase não responde ou não tem as chaves comerciais — e o manifesto
 * local nem traz as chaves obrigatórias dele (`default_price_full` etc.),
 * então o hook fica em erro e a página perde a entrada escalonada e o
 * simulador. A Nova Home só precisa das FAIXAS de entrada, que existem
 * no fallback local (decisão comercial 06/12/2026, mesmos valores do
 * concept): quando a leitura do banco falha, as faixas do fallback
 * assumem — com o aviso de fonte temporária — em vez de esconder o
 * simulador. Nada aqui inventa valor: tudo vem do manifesto local.
 */

export type NovaHomePricing = Pick<
  PricingSettings,
  "defaultDepositAmount" | "depositTiers"
> & {
  depositTiersSource: CommercialRulesSource;
};

/** Faixas de entrada do manifesto local temporário, ou null se inválido. */
export function getLocalFallbackPricing(): NovaHomePricing | null {
  try {
    const settings = getLocalFallbackSettings();
    const read = (key: string): number => {
      const value = Number(settings.get(key));
      if (!Number.isFinite(value) || value < 0) {
        throw new Error(`fallback local inválido: ${key}`);
      }
      return value;
    };
    const tiers: DepositTiers = {
      tier1MaxPrice: read("deposit_tier_1_max_price"),
      tier1Amount: read("deposit_tier_1_amount"),
      tier2MaxPrice: read("deposit_tier_2_max_price"),
      tier2Amount: read("deposit_tier_2_amount"),
      tier3Amount: read("deposit_tier_3_amount"),
    };
    if (
      tiers.tier1MaxPrice <= 0 ||
      tiers.tier2MaxPrice <= tiers.tier1MaxPrice
    ) {
      return null;
    }
    return {
      defaultDepositAmount: tiers.tier1Amount,
      depositTiers: tiers,
      depositTiersSource: "local-fallback",
    };
  } catch {
    return null;
  }
}

export type PricingQueryShape = {
  data?: Pick<PricingSettings, "defaultDepositAmount" | "depositTiers"> & {
    depositTiersSource?: CommercialRulesSource;
  };
  isError: boolean;
};

/**
 * Preço efetivo: o dado do banco quando existe; o fallback local quando
 * a leitura falhou. Enquanto a leitura está pendente, não há dado efetivo
 * (o componente mostra "Carregando…"). Sem dado e sem erro, também não
 * há dado efetivo.
 */
export function resolveNovaHomePricing(
  pricing: PricingQueryShape,
): NovaHomePricing | undefined {
  if (pricing.data) {
    return {
      defaultDepositAmount: pricing.data.defaultDepositAmount,
      depositTiers: pricing.data.depositTiers,
      depositTiersSource: pricing.data.depositTiersSource ?? "supabase",
    };
  }
  if (pricing.isError) {
    return getLocalFallbackPricing() ?? undefined;
  }
  return undefined;
}
