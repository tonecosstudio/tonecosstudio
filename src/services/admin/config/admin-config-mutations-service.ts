import { assertValidCommercialSettingValues } from "@/lib/system-settings-write-validation";
import { callAdminRpc } from "@/services/admin/rpc/admin-rpc-gateway";
import {
  requireAdminRpcIntegerField,
  requireAdminRpcMatchingId,
  requireAdminRpcUuid,
} from "@/services/admin/rpc/admin-rpc-results";

type JsonValue = string | number | boolean | null | JsonObject | JsonValue[];

interface JsonObject {
  [key: string]: JsonValue | undefined;
}


const SENSITIVE_PUBLIC_SETTING_KEY_PATTERN =
  /(^|_)(secret|token|password|private_key|service[_-]?role|credential|api_key|client_secret|access_token|refresh_token)($|_)/i;


function normalizeSettingKey(key: string): string {
  return key.trim().toLowerCase();
}

function assertPublicSystemSettingKeys(updates: Record<string, string>): void {
  for (const rawKey of Object.keys(updates)) {
    const key = normalizeSettingKey(rawKey);

    if (!key || SENSITIVE_PUBLIC_SETTING_KEY_PATTERN.test(key)) {
      throw new Error(
        `Configuracao sensivel nao pode ser salva em system_settings publico: ${rawKey}`,
      );
    }
  }
}

function compactPayload(input: Record<string, JsonValue | undefined>): JsonObject {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  ) as JsonObject;
}

export async function upsertAdminSystemSettings(updates: Record<string, string>): Promise<void> {
  assertPublicSystemSettingKeys(updates);
  assertValidCommercialSettingValues(updates);
  const expectedCount = Object.keys(updates).length;

  if (expectedCount === 0) {
    throw new Error("Nenhuma configuracao fornecida");
  }

  const result = await callAdminRpc<unknown>("admin_upsert_system_settings", {
    p_updates: updates,
  });

  requireAdminRpcIntegerField(result, "updated", "System settings update", expectedCount);
}

export async function updateAdminPaymentSetting(input: {
  key: string;
  value: string;
}): Promise<void> {
  const result = await callAdminRpc<unknown>("admin_update_payment_setting", {
    p_key: input.key,
    p_value: input.value,
  });

  const expectedKey = normalizeSettingKey(input.key);
  if (result !== expectedKey) {
    throw new Error("Payment setting update returned an unexpected key");
  }
}

export async function updateAdminProductionSetting(input: {
  key: string;
  value: string;
}): Promise<void> {
  const result = await callAdminRpc<unknown>("admin_update_production_setting", {
    p_key: input.key,
    p_value: input.value,
  });

  const expectedKey = normalizeSettingKey(input.key);
  if (result !== expectedKey) {
    throw new Error("Production setting update returned an unexpected key");
  }
}

export async function saveSubscriptionPlanConfigurationRpc(input: {
  id?: string;
  data: Record<string, JsonValue | undefined>;
}): Promise<void> {
  const result = await callAdminRpc<unknown>("admin_save_subscription_plan_configuration", {
    p_plan_id: input.id ?? null,
    p_data: compactPayload(input.data),
  });

  if (input.id) {
    requireAdminRpcMatchingId(result, input.id, "Subscription plan configuration save");
  } else {
    requireAdminRpcUuid(result, "Subscription plan configuration save");
  }
}
