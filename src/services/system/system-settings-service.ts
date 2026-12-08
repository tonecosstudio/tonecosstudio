import { CONTACT, NOTIFICATIONS, UI } from "@/config/constants";
import { supabase } from "@/integrations/supabase/client";
import { upsertAdminSystemSettings } from "@/services/admin/config/admin-config-mutations-service";

export interface SystemSettings {
  company_name: string;
  company_address: string;
  company_logo_url: string;
  cnpj?: string;
  legal_name?: string;

  contact_email: string;
  support_email: string;
  privacy_email: string;
  dpo_email: string;
  phone_primary?: string;
  phone_whatsapp?: string;
  business_hours: string;

  website_url: string;
  facebook_url?: string;
  instagram_url?: string;
  twitter_url?: string;
  youtube_url?: string;

  default_price_full: number;
  default_price_pix: number;
  default_deposit_amount: number;
  pix_discount_percentage: number;
  // Entrada escalonada (opcional; sem elas vale default_deposit_amount).
  deposit_tier_1_max_price?: number;
  deposit_tier_1_amount?: number;
  deposit_tier_2_max_price?: number;
  deposit_tier_2_amount?: number;
  deposit_tier_3_amount?: number;
  // Regras TONART Coins (opcional; sem elas o simulador não calcula).
  coins_cashback_base_percent?: number;
  coins_cashback_collector_percent?: number;
  coins_cashback_legend_percent?: number;
  coins_usage_cap_percent?: number;
  coins_plan_bonus_per_piece?: number;
  max_installments_no_interest: number;
  max_installments_with_interest: number;

  production_days_min: number;
  production_days_max: number;
  shipping_business_days: number;
  sales_duration_days: number;
  delivery_interval_days: number;
  character_choice_days: number;
  balance_payment_days: number;
  exchange_deadline_days: number;
  days_to_next_delivery: number;

  user_online_threshold_minutes: number;
  notification_polling_interval_ms: number;
  toast_duration_ms: number;

  default_page_size: number;
  search_debounce_ms: number;
  input_debounce_ms: number;
  image_compression_quality: number;
  max_image_size_mb: number;

  hero_image_url?: string;
}

const PRESENTATION_DEFAULTS = {
  company_name: CONTACT.COMPANY_NAME,
  company_address: CONTACT.COMPANY_ADDRESS,
  company_logo_url: CONTACT.COMPANY_LOGO_URL,
  contact_email: CONTACT.CONTACT_EMAIL,
  support_email: CONTACT.SUPPORT_EMAIL,
  privacy_email: CONTACT.PRIVACY_EMAIL,
  dpo_email: CONTACT.DPO_EMAIL,
  business_hours: CONTACT.BUSINESS_HOURS,
  website_url: CONTACT.WEBSITE_URL,
  user_online_threshold_minutes: NOTIFICATIONS.USER_ONLINE_THRESHOLD_MINUTES,
  notification_polling_interval_ms: NOTIFICATIONS.POLLING_INTERVAL_MS,
  toast_duration_ms: NOTIFICATIONS.TOAST_DURATION_MS,
  default_page_size: UI.DEFAULT_PAGE_SIZE,
  search_debounce_ms: UI.SEARCH_DEBOUNCE_MS,
  input_debounce_ms: UI.INPUT_DEBOUNCE_MS,
  image_compression_quality: UI.IMAGE_COMPRESSION_QUALITY,
  max_image_size_mb: UI.MAX_IMAGE_SIZE_MB,
  hero_image_url: undefined,
} satisfies Partial<SystemSettings>;

/**
 * Browser-readable settings are intentionally allowlisted. Payment keys, links,
 * credentials and any future administrative setting must never be fetched by the
 * normal public settings loader just because they share the system_settings table.
 */
const PUBLIC_SYSTEM_SETTING_KEYS = [
  "company_name",
  "company_address",
  "company_logo_url",
  "cnpj",
  "legal_name",
  "contact_email",
  "support_email",
  "privacy_email",
  "dpo_email",
  "phone_primary",
  "phone_whatsapp",
  "business_hours",
  "website_url",
  "facebook_url",
  "instagram_url",
  "twitter_url",
  "youtube_url",
  "default_price_full",
  "default_price_pix",
  "default_deposit_amount",
  "pix_discount_percentage",
  "deposit_tier_1_max_price",
  "deposit_tier_1_amount",
  "deposit_tier_2_max_price",
  "deposit_tier_2_amount",
  "deposit_tier_3_amount",
  "coins_cashback_base_percent",
  "coins_cashback_collector_percent",
  "coins_cashback_legend_percent",
  "coins_usage_cap_percent",
  "coins_plan_bonus_per_piece",
  "max_installments_no_interest",
  "max_installments_with_interest",
  "production_days_min",
  "production_days_max",
  "shipping_business_days",
  "sales_duration_days",
  "delivery_interval_days",
  "character_choice_days",
  "balance_payment_days",
  "exchange_deadline_days",
  "days_to_next_delivery",
  "user_online_threshold_minutes",
  "notification_polling_interval_ms",
  "toast_duration_ms",
  "default_page_size",
  "search_debounce_ms",
  "input_debounce_ms",
  "image_compression_quality",
  "max_image_size_mb",
  "hero_image_url",
] as const satisfies readonly (keyof SystemSettings)[];

const NUMERIC_SETTING_KEYS = [
  "default_price_full",
  "default_price_pix",
  "default_deposit_amount",
  "pix_discount_percentage",
  "deposit_tier_1_max_price",
  "deposit_tier_1_amount",
  "deposit_tier_2_max_price",
  "deposit_tier_2_amount",
  "deposit_tier_3_amount",
  "coins_cashback_base_percent",
  "coins_cashback_collector_percent",
  "coins_cashback_legend_percent",
  "coins_usage_cap_percent",
  "coins_plan_bonus_per_piece",
  "max_installments_no_interest",
  "max_installments_with_interest",
  "production_days_min",
  "production_days_max",
  "shipping_business_days",
  "sales_duration_days",
  "delivery_interval_days",
  "character_choice_days",
  "balance_payment_days",
  "exchange_deadline_days",
  "days_to_next_delivery",
  "user_online_threshold_minutes",
  "notification_polling_interval_ms",
  "toast_duration_ms",
  "default_page_size",
  "search_debounce_ms",
  "input_debounce_ms",
  "image_compression_quality",
  "max_image_size_mb",
] as const satisfies readonly (keyof SystemSettings)[];

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Erro desconhecido";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unwrapSettingsPayload(rawSettings: unknown): Record<string, unknown> {
  if (!isRecord(rawSettings)) return {};

  const nestedSettings = rawSettings.settings;
  if (isRecord(nestedSettings)) return nestedSettings;

  return rawSettings;
}

function requireFiniteSetting(
  settings: Record<string, unknown>,
  key: keyof SystemSettings,
  options: { min: number; max?: number; integer?: boolean },
): number {
  const raw = settings[key];
  const value =
    raw === "" || raw === null || raw === undefined ? Number.NaN : Number(raw);
  const max = options.max ?? Number.POSITIVE_INFINITY;

  if (
    !Number.isFinite(value) ||
    value < options.min ||
    value > max ||
    (options.integer && !Number.isInteger(value))
  ) {
    throw new Error(`Configuração oficial inválida ou ausente: ${String(key)}`);
  }

  return value;
}

export function normalizeSystemSettings(rawSettings: unknown): SystemSettings {
  const settings = unwrapSettingsPayload(rawSettings);
  const normalized: Record<string, unknown> = { ...settings };

  NUMERIC_SETTING_KEYS.forEach((key) => {
    const value = normalized[key];
    if (value === undefined || value === null || value === "") return;

    const numericValue = Number(value);
    if (Number.isFinite(numericValue)) {
      normalized[key] = numericValue;
    }
  });

  const defaultPriceFull = requireFiniteSetting(
    normalized,
    "default_price_full",
    {
      min: Number.EPSILON,
    },
  );
  const defaultPricePix = requireFiniteSetting(
    normalized,
    "default_price_pix",
    {
      min: Number.EPSILON,
      max: defaultPriceFull,
    },
  );
  const defaultDepositAmount = requireFiniteSetting(
    normalized,
    "default_deposit_amount",
    {
      min: 0,
      max: Math.min(defaultPriceFull, defaultPricePix),
    },
  );
  const pixDiscountPercentage = requireFiniteSetting(
    normalized,
    "pix_discount_percentage",
    { min: 0, max: 100 },
  );

  // Entrada escalonada: as cinco chaves formam um conjunto — ou todas
  // existem e são consistentes, ou nenhuma existe (vale a entrada única).
  const depositTierKeys = [
    "deposit_tier_1_max_price",
    "deposit_tier_1_amount",
    "deposit_tier_2_max_price",
    "deposit_tier_2_amount",
    "deposit_tier_3_amount",
  ] as const;
  const presentDepositTierKeys = depositTierKeys.filter(
    (key) =>
      normalized[key] !== undefined &&
      normalized[key] !== null &&
      normalized[key] !== "",
  );
  if (presentDepositTierKeys.length > 0) {
    if (presentDepositTierKeys.length !== depositTierKeys.length) {
      throw new Error(
        `Configuração oficial inválida ou ausente: ${String(depositTierKeys.find((key) => !presentDepositTierKeys.includes(key)))}`,
      );
    }
    const depositTier1MaxPrice = requireFiniteSetting(
      normalized,
      "deposit_tier_1_max_price",
      { min: Number.EPSILON },
    );
    requireFiniteSetting(normalized, "deposit_tier_1_amount", {
      min: 0,
      max: depositTier1MaxPrice,
    });
    const depositTier2MaxPrice = requireFiniteSetting(
      normalized,
      "deposit_tier_2_max_price",
      { min: Number.EPSILON },
    );
    requireFiniteSetting(normalized, "deposit_tier_2_amount", {
      min: 0,
      max: depositTier2MaxPrice,
    });
    requireFiniteSetting(normalized, "deposit_tier_3_amount", {
      min: 0,
      max: depositTier2MaxPrice,
    });
    if (depositTier2MaxPrice <= depositTier1MaxPrice) {
      throw new Error(
        "Configuração oficial inválida ou ausente: deposit_tier_2_max_price",
      );
    }
  }

  // Regras TONART Coins: o mesmo conjunto — todas ou nenhuma.
  const coinsRuleKeys = [
    "coins_cashback_base_percent",
    "coins_cashback_collector_percent",
    "coins_cashback_legend_percent",
    "coins_usage_cap_percent",
    "coins_plan_bonus_per_piece",
  ] as const;
  const presentCoinsRuleKeys = coinsRuleKeys.filter(
    (key) =>
      normalized[key] !== undefined &&
      normalized[key] !== null &&
      normalized[key] !== "",
  );
  if (presentCoinsRuleKeys.length > 0) {
    if (presentCoinsRuleKeys.length !== coinsRuleKeys.length) {
      throw new Error(
        `Configuração oficial inválida ou ausente: ${String(coinsRuleKeys.find((key) => !presentCoinsRuleKeys.includes(key)))}`,
      );
    }
    const coinsCashbackBase = requireFiniteSetting(
      normalized,
      "coins_cashback_base_percent",
      { min: 0, max: 100 },
    );
    const coinsCashbackCollector = requireFiniteSetting(
      normalized,
      "coins_cashback_collector_percent",
      { min: 0, max: 100 },
    );
    const coinsCashbackLegend = requireFiniteSetting(
      normalized,
      "coins_cashback_legend_percent",
      { min: 0, max: 100 },
    );
    requireFiniteSetting(normalized, "coins_usage_cap_percent", {
      min: 0,
      max: 100,
    });
    requireFiniteSetting(normalized, "coins_plan_bonus_per_piece", {
      min: 0,
      integer: true,
    });
    if (coinsCashbackCollector < coinsCashbackBase) {
      throw new Error(
        "Configuração oficial inválida ou ausente: coins_cashback_collector_percent",
      );
    }
    if (coinsCashbackLegend < coinsCashbackCollector) {
      throw new Error(
        "Configuração oficial inválida ou ausente: coins_cashback_legend_percent",
      );
    }
  }
  const maxInstallmentsNoInterest = requireFiniteSetting(
    normalized,
    "max_installments_no_interest",
    { min: 1, integer: true },
  );
  const maxInstallmentsWithInterest = requireFiniteSetting(
    normalized,
    "max_installments_with_interest",
    { min: 1, integer: true },
  );

  const productionDaysMin = requireFiniteSetting(
    normalized,
    "production_days_min",
    {
      min: 1,
      max: 3650,
      integer: true,
    },
  );
  const productionDaysMax = requireFiniteSetting(
    normalized,
    "production_days_max",
    {
      min: productionDaysMin,
      max: 3650,
      integer: true,
    },
  );
  const shippingBusinessDays = requireFiniteSetting(
    normalized,
    "shipping_business_days",
    {
      min: 1,
      max: 31,
      integer: true,
    },
  );
  const salesDurationDays = requireFiniteSetting(
    normalized,
    "sales_duration_days",
    {
      min: 1,
      max: 3650,
      integer: true,
    },
  );
  const deliveryIntervalDays = requireFiniteSetting(
    normalized,
    "delivery_interval_days",
    {
      min: 1,
      max: 3650,
      integer: true,
    },
  );
  const characterChoiceDays = requireFiniteSetting(
    normalized,
    "character_choice_days",
    {
      min: 1,
      max: 365,
      integer: true,
    },
  );
  const balancePaymentDays = requireFiniteSetting(
    normalized,
    "balance_payment_days",
    {
      min: 1,
      max: 365,
      integer: true,
    },
  );
  const exchangeDeadlineDays = requireFiniteSetting(
    normalized,
    "exchange_deadline_days",
    {
      min: 0,
      max: 365,
      integer: true,
    },
  );
  const daysToNextDelivery = requireFiniteSetting(
    normalized,
    "days_to_next_delivery",
    {
      min: 1,
      max: 3650,
      integer: true,
    },
  );

  return {
    ...PRESENTATION_DEFAULTS,
    ...normalized,
    default_price_full: defaultPriceFull,
    default_price_pix: defaultPricePix,
    default_deposit_amount: defaultDepositAmount,
    pix_discount_percentage: pixDiscountPercentage,
    max_installments_no_interest: maxInstallmentsNoInterest,
    max_installments_with_interest: maxInstallmentsWithInterest,
    production_days_min: productionDaysMin,
    production_days_max: productionDaysMax,
    shipping_business_days: shippingBusinessDays,
    sales_duration_days: salesDurationDays,
    delivery_interval_days: deliveryIntervalDays,
    character_choice_days: characterChoiceDays,
    balance_payment_days: balancePaymentDays,
    exchange_deadline_days: exchangeDeadlineDays,
    days_to_next_delivery: daysToNextDelivery,
  } as SystemSettings;
}

export async function readSystemSettings(): Promise<SystemSettings> {
  const { data, error } = await supabase
    .from("system_settings")
    .select("key,value")
    .in("key", [...PUBLIC_SYSTEM_SETTING_KEYS]);

  if (error) {
    throw new Error(
      `Configurações oficiais do sistema estão indisponíveis: ${error.message}`,
    );
  }

  const settings = Object.fromEntries(
    (data ?? []).map(({ key, value }) => [key, value]),
  );

  return normalizeSystemSettings(settings);
}

export async function updateSystemSettingValue(
  key: string,
  value: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    await upsertAdminSystemSettings({ [key]: value });

    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: getErrorMessage(error) };
  }
}

export async function updateSystemSettingsValues(
  settings: Record<string, string>,
): Promise<{ success: boolean; error?: string }> {
  try {
    await upsertAdminSystemSettings(settings);

    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: getErrorMessage(error) };
  }
}
