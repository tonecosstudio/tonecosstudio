/**
 * Pricing Service - SSOT (Single Source of Truth)
 * Centralizes price and fee configuration used across the app.
 */

import { supabase } from "@/integrations/supabase/client";
import { log } from "@/lib/logger";
import { parseSystemSettingNumber } from "@/lib/system-settings-values";
import {
  FALLBACK_DEPOSIT_TIER_KEYS,
  getLocalFallbackSettings,
  type CommercialRulesSource,
} from "@/services/commercial/tonart-commercial-fallback";
import { BATCH } from "@/config/constants";

export { formatCurrency } from "@/lib/utils";

/**
 * Entrada escalonada da pré-venda TONART (decisão comercial 06/12/2026):
 * até o teto da faixa 1, a entrada é o valor da faixa 1; até o teto da
 * faixa 2, o valor da faixa 2; acima disso, o valor da faixa 3. Os valores
 * vivem no Supabase system_settings — nunca como constantes no navegador.
 * Sem as faixas configuradas, a entrada segue o valor único oficial.
 */
export interface DepositTiers {
  tier1MaxPrice: number;
  tier1Amount: number;
  tier2MaxPrice: number;
  tier2Amount: number;
  tier3Amount: number;
}

export interface PricingSettings {
  defaultPriceFull: number;
  defaultPricePix: number;
  defaultDepositAmount: number;
  depositTiers?: DepositTiers;
  /** De onde vieram as faixas: banco ("supabase") ou fallback local. */
  depositTiersSource?: CommercialRulesSource;
  pixDiscountPercentage: number;
  monthlyProductionLimit: number;
  salesOpenDay: number;
  currentMonthLimit?: number;
  currentMonthSold?: number;
  currentMonthAvailable?: number;
  currentMonthPercentage?: number;
}

export interface TaxRates {
  taxPix: number;
  taxSaleInstallment: number;
  taxInstallment6x: number;
  taxInstallment10xStore: number;
  taxInstallment10xClient: number;
}

const REQUIRED_COMMERCIAL_KEYS = [
  "default_price_full",
  "default_price_pix",
  "default_deposit_amount",
  "pix_discount_percentage",
] as const;

const OPTIONAL_OPERATIONAL_KEYS = [
  "monthly_production_limit",
  "sales_open_day",
] as const;

const DEPOSIT_TIER_KEYS = [
  "deposit_tier_1_max_price",
  "deposit_tier_1_amount",
  "deposit_tier_2_max_price",
  "deposit_tier_2_amount",
  "deposit_tier_3_amount",
] as const;

let cachedSettings: PricingSettings | null = null;
let cacheTimestamp = 0;
const CACHE_DURATION = 5 * 60 * 1000;

function assertFiniteInRange(
  key: string,
  value: number,
  { min, max = Number.POSITIVE_INFINITY }: { min: number; max?: number },
): number {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`Configuração comercial inválida: ${key}`);
  }

  return value;
}

function readRequiredSetting(
  settings: Map<string, unknown>,
  key: string,
): number {
  if (!settings.has(key)) {
    throw new Error(`Configuração comercial ausente: ${key}`);
  }

  return parseSystemSettingNumber(key, settings.get(key));
}

function readOptionalSetting(
  settings: Map<string, unknown>,
  key: string,
  fallback: number,
): number {
  if (!settings.has(key)) {
    return fallback;
  }

  return parseSystemSettingNumber(key, settings.get(key));
}

/**
 * Entrada escalonada: as cinco chaves formam um conjunto — ou todas
 * existem e são consistentes, ou nenhuma existe (vale a entrada única).
 */
function readDepositTiers(
  settings: Map<string, unknown>,
): DepositTiers | undefined {
  const present = DEPOSIT_TIER_KEYS.filter((key) => settings.has(key));
  if (present.length === 0) return undefined;
  if (present.length !== DEPOSIT_TIER_KEYS.length) {
    throw new Error(
      "Configuração comercial inválida: deposit_tier_1_max_price",
    );
  }

  const tier1MaxPrice = assertFiniteInRange(
    "deposit_tier_1_max_price",
    parseSystemSettingNumber(
      "deposit_tier_1_max_price",
      settings.get("deposit_tier_1_max_price"),
    ),
    { min: Number.EPSILON },
  );
  const tier1Amount = assertFiniteInRange(
    "deposit_tier_1_amount",
    parseSystemSettingNumber(
      "deposit_tier_1_amount",
      settings.get("deposit_tier_1_amount"),
    ),
    { min: 0, max: tier1MaxPrice },
  );
  const tier2MaxPrice = assertFiniteInRange(
    "deposit_tier_2_max_price",
    parseSystemSettingNumber(
      "deposit_tier_2_max_price",
      settings.get("deposit_tier_2_max_price"),
    ),
    { min: Number.EPSILON },
  );
  const tier2Amount = assertFiniteInRange(
    "deposit_tier_2_amount",
    parseSystemSettingNumber(
      "deposit_tier_2_amount",
      settings.get("deposit_tier_2_amount"),
    ),
    { min: 0, max: tier2MaxPrice },
  );
  const tier3Amount = assertFiniteInRange(
    "deposit_tier_3_amount",
    parseSystemSettingNumber(
      "deposit_tier_3_amount",
      settings.get("deposit_tier_3_amount"),
    ),
    { min: 0, max: tier2MaxPrice },
  );

  if (tier2MaxPrice <= tier1MaxPrice) {
    throw new Error(
      "Configuração comercial inválida: deposit_tier_2_max_price",
    );
  }

  return {
    tier1MaxPrice,
    tier1Amount,
    tier2MaxPrice,
    tier2Amount,
    tier3Amount,
  };
}

/**
 * Entrada da pré-venda para o valor total da peça. Com as faixas
 * escalonadas configuradas, aplica a faixa; sem elas, usa a entrada única
 * oficial (defaultDepositAmount). Total inválido lança erro em vez de
 * inventar um valor.
 */
export function calculateDepositForPrice(
  totalPrice: number,
  settings: Pick<PricingSettings, "defaultDepositAmount" | "depositTiers">,
): number {
  if (!Number.isFinite(totalPrice) || totalPrice < 0) {
    throw new Error("Configuração comercial inválida: totalPrice");
  }
  const tiers = settings.depositTiers;
  if (!tiers) return settings.defaultDepositAmount;
  if (totalPrice <= tiers.tier1MaxPrice) return tiers.tier1Amount;
  if (totalPrice <= tiers.tier2MaxPrice) return tiers.tier2Amount;
  return tiers.tier3Amount;
}

/**
 * Faixas de entrada: o banco vence quando tem as cinco chaves. Sem
 * nenhuma chave no banco, valem as faixas do fallback local temporário
 * (mesmos valores da decisão comercial) e quem exibe avisa a fonte.
 * Conjunto parcial continua falhando fechado — o fallback não completa
 * um conjunto parcial do banco.
 */
function readDepositTiersWithFallback(settings: Map<string, unknown>): {
  depositTiers?: DepositTiers;
  depositTiersSource?: CommercialRulesSource;
} {
  const present = FALLBACK_DEPOSIT_TIER_KEYS.filter((key) => settings.has(key));
  if (present.length === FALLBACK_DEPOSIT_TIER_KEYS.length) {
    return {
      depositTiers: readDepositTiers(settings),
      depositTiersSource: "supabase",
    };
  }
  if (present.length > 0) {
    // Lança a mesma falha fechada de antes (conjunto parcial).
    readDepositTiers(settings);
  }
  log.warn("Entrada escalonada do fallback local (faixas ausentes no banco)");
  const fallbackSettings = new Map<string, unknown>(getLocalFallbackSettings());
  return {
    depositTiers: readDepositTiers(fallbackSettings),
    depositTiersSource: "local-fallback",
  };
}

export async function fetchPricingSettings(
  options: { forceRefresh?: boolean } = {},
): Promise<PricingSettings> {
  const now = Date.now();
  if (
    !options.forceRefresh &&
    cachedSettings &&
    now - cacheTimestamp < CACHE_DURATION
  ) {
    return cachedSettings;
  }

  try {
    const keys = [
      ...REQUIRED_COMMERCIAL_KEYS,
      ...OPTIONAL_OPERATIONAL_KEYS,
      ...DEPOSIT_TIER_KEYS,
    ];
    const { data: systemSettings, error } = await supabase
      .from("system_settings")
      .select("key, value")
      .in("key", keys);

    if (error) {
      throw new Error(
        `Falha ao carregar configuração comercial: ${error.message}`,
      );
    }

    const settingValues = new Map<string, unknown>();
    (systemSettings ?? []).forEach((setting) => {
      settingValues.set(setting.key, setting.value);
    });

    const defaultPriceFull = assertFiniteInRange(
      "default_price_full",
      readRequiredSetting(settingValues, "default_price_full"),
      { min: Number.EPSILON },
    );
    const defaultPricePix = assertFiniteInRange(
      "default_price_pix",
      readRequiredSetting(settingValues, "default_price_pix"),
      { min: Number.EPSILON, max: defaultPriceFull },
    );
    const defaultDepositAmount = assertFiniteInRange(
      "default_deposit_amount",
      readRequiredSetting(settingValues, "default_deposit_amount"),
      { min: 0, max: Math.min(defaultPriceFull, defaultPricePix) },
    );
    const pixDiscountPercentage = assertFiniteInRange(
      "pix_discount_percentage",
      readRequiredSetting(settingValues, "pix_discount_percentage"),
      { min: 0, max: 100 },
    );
    const { depositTiers, depositTiersSource } =
      readDepositTiersWithFallback(settingValues);

    const monthlyProductionLimit = assertFiniteInRange(
      "monthly_production_limit",
      readOptionalSetting(
        settingValues,
        "monthly_production_limit",
        BATCH.MONTHLY_PRODUCTION_LIMIT,
      ),
      { min: 1 },
    );
    const salesOpenDay = assertFiniteInRange(
      "sales_open_day",
      readOptionalSetting(
        settingValues,
        "sales_open_day",
        BATCH.SALES_OPEN_DAY,
      ),
      { min: 1, max: 31 },
    );

    if (
      !Number.isInteger(monthlyProductionLimit) ||
      !Number.isInteger(salesOpenDay)
    ) {
      throw new Error(
        "Configuração operacional de vendas deve usar números inteiros",
      );
    }

    const settings: PricingSettings = {
      defaultPriceFull,
      defaultPricePix,
      defaultDepositAmount,
      ...(depositTiers ? { depositTiers, depositTiersSource } : {}),
      pixDiscountPercentage,
      monthlyProductionLimit,
      salesOpenDay,
    };

    try {
      const { data: productionData, error: prodError } = await supabase.rpc(
        "get_current_production_limit",
      );

      if (!prodError && productionData && productionData.length > 0) {
        const current = productionData[0];
        const currentMonthLimit = Number(current.prod_global_limit);
        const currentMonthSold = Number(current.prod_units_sold);
        const currentMonthAvailable = Number(current.prod_available);
        const currentMonthPercentage = Number(current.prod_percentage_sold);

        if (
          [
            currentMonthLimit,
            currentMonthSold,
            currentMonthAvailable,
            currentMonthPercentage,
          ].every(Number.isFinite)
        ) {
          settings.currentMonthLimit = currentMonthLimit;
          settings.currentMonthSold = currentMonthSold;
          settings.currentMonthAvailable = currentMonthAvailable;
          settings.currentMonthPercentage = currentMonthPercentage;
        }
      }
    } catch {
      // Production metrics are optional and must never replace commercial pricing.
    }

    cachedSettings = settings;
    cacheTimestamp = now;
    return settings;
  } catch (error) {
    log.error("Erro ao buscar configurações de preços", { error });
    throw error;
  }
}

export function clearPricingCache() {
  cachedSettings = null;
  cacheTimestamp = 0;
}

export const TAX_RATES: TaxRates = {
  taxPix: 0.01,
  taxSaleInstallment: 0.0498,
  taxInstallment6x: 0.0996,
  taxInstallment10xStore: 0.1493,
  taxInstallment10xClient: 0.2065,
};

export function calculatePixPrice(
  fullPrice: number,
  discountPercentage: number,
): number {
  return fullPrice * (1 - discountPercentage / 100);
}

export function calculateRemaining(
  totalPrice: number,
  depositAmount: number,
): number {
  return totalPrice - depositAmount;
}

export function calculateNetValues(
  fullPrice: number,
  pixDiscountPercentage: number,
) {
  const pixPrice = calculatePixPrice(fullPrice, pixDiscountPercentage);
  const safePercentage = (amount: number, base: number) =>
    base > 0 ? (amount / base) * 100 : 0;

  const pixTax = pixPrice * TAX_RATES.taxPix;
  const netPix = pixPrice - pixTax;

  const tax6xSale = fullPrice * TAX_RATES.taxSaleInstallment;
  const tax6xInstallment = fullPrice * TAX_RATES.taxInstallment6x;
  const net6x = fullPrice - tax6xSale - tax6xInstallment;

  const tax10xStoreSale = fullPrice * TAX_RATES.taxSaleInstallment;
  const tax10xStoreInstallment = fullPrice * TAX_RATES.taxInstallment10xStore;
  const net10xStore = fullPrice - tax10xStoreSale - tax10xStoreInstallment;

  const clientSurcharge = fullPrice * TAX_RATES.taxInstallment10xClient;
  const priceWithInterest = fullPrice + clientSurcharge;
  const tax10xClientSale = fullPrice * TAX_RATES.taxSaleInstallment;
  const tax10xClientInstallment = fullPrice * TAX_RATES.taxInstallment10xClient;
  const net10xClient =
    priceWithInterest - tax10xClientSale - tax10xClientInstallment;

  return {
    pix: {
      clientPays: pixPrice,
      tax: pixTax,
      youReceive: netPix,
      percentage: safePercentage(netPix, pixPrice),
    },
    installment6x: {
      clientPays: fullPrice,
      installmentValue: fullPrice / 6,
      taxes: tax6xSale + tax6xInstallment,
      youReceive: net6x,
      percentage: safePercentage(net6x, fullPrice),
    },
    installment10xStore: {
      clientPays: fullPrice,
      installmentValue: fullPrice / 10,
      taxes: tax10xStoreSale + tax10xStoreInstallment,
      youReceive: net10xStore,
      percentage: safePercentage(net10xStore, fullPrice),
    },
    installment10xClient: {
      clientPays: priceWithInterest,
      installmentValue: priceWithInterest / 10,
      surcharge: clientSurcharge,
      taxes: tax10xClientSale + tax10xClientInstallment,
      youReceive: net10xClient,
      percentage: safePercentage(net10xClient, fullPrice),
    },
  };
}
