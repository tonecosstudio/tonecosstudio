import { supabase } from "@/integrations/supabase/client";
import { log } from "@/lib/logger";
import { parseSystemSettingNumber } from "@/lib/system-settings-values";
import {
  FALLBACK_DEPOSIT_TIER_KEYS as KEYS,
  getLocalFallbackSettings,
} from "@/services/commercial/tonart-commercial-fallback";

/**
 * Entrada para reservar, por faixa de preço. Os valores são os que a equipe
 * salva em Painel > Regras (`system_settings`). Só quando o banco não tem
 * nenhuma das cinco chaves valem os valores padrão do projeto; um conjunto
 * incompleto ou incoerente é recusado, para nunca cobrar um valor errado.
 */
export type DepositTiers = {
  tier1MaxPrice: number;
  tier1Amount: number;
  tier2MaxPrice: number;
  tier2Amount: number;
  tier3Amount: number;
};

function readTiers(settings: ReadonlyMap<string, unknown>): DepositTiers {
  const [tier1MaxPrice, tier1Amount, tier2MaxPrice, tier2Amount, tier3Amount] =
    KEYS.map((key) => {
      if (!settings.has(key)) throw new Error(`Entrada sem valor: ${key}`);
      const value = parseSystemSettingNumber(key, settings.get(key));
      if (value < 0) throw new Error(`Entrada inválida: ${key}`);
      return value;
    });
  if (tier1MaxPrice <= 0 || tier2MaxPrice <= tier1MaxPrice) {
    throw new Error("Entrada inválida: faixas fora de ordem");
  }
  if (
    tier1Amount > tier1MaxPrice ||
    tier2Amount > tier2MaxPrice ||
    tier3Amount > tier2MaxPrice
  ) {
    throw new Error("Entrada inválida: maior que o preço da faixa");
  }
  return {
    tier1MaxPrice,
    tier1Amount,
    tier2MaxPrice,
    tier2Amount,
    tier3Amount,
  };
}

/** Valores padrão do projeto, iguais aos da decisão comercial. */
export function standardDepositTiers(): DepositTiers {
  return readTiers(getLocalFallbackSettings());
}

export async function fetchDepositTiers(): Promise<DepositTiers> {
  const { data, error } = await supabase
    .from("system_settings")
    .select("key, value")
    .in("key", [...KEYS]);
  if (error) {
    log.error("Erro ao buscar as faixas de entrada", { error });
    throw new Error(`Falha ao carregar a entrada: ${error.message}`);
  }
  const settings = new Map<string, unknown>(
    (data ?? []).map(({ key, value }) => [key, value]),
  );
  return settings.size === 0 ? standardDepositTiers() : readTiers(settings);
}

export function depositForPrice(price: number, tiers: DepositTiers): number {
  if (!Number.isFinite(price) || price < 0) {
    throw new Error("Preço inválido para calcular a entrada");
  }
  if (price <= tiers.tier1MaxPrice) return tiers.tier1Amount;
  if (price <= tiers.tier2MaxPrice) return tiers.tier2Amount;
  return tiers.tier3Amount;
}
