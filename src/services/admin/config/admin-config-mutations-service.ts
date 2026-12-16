import { assertValidCommercialSettingValues } from "@/lib/system-settings-write-validation";
import { callAdminRpc } from "@/services/admin/rpc/admin-rpc-gateway";
import {
  requireAdminRpcIntegerField,
  requireAdminRpcMatchingId,
  requireAdminRpcRecord,
  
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

function requireUuidArrayField(
  record: Record<string, unknown>,
  field: string,
  operation: string,
): string[] {
  const value = record[field];
  if (!Array.isArray(value)) {
    throw new Error(`${operation} returned an invalid ${field}`);
  }

  return value.map((item) => requireAdminRpcUuid(item, operation));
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





export async function savePricingTierPlanRpc(input: {
  id?: string;
  data: JsonObject;
}): Promise<void> {
  const result = await callAdminRpc<unknown>("admin_save_pricing_tier_plan", {
    p_tier_id: input.id ?? null,
    p_data: input.data,
  });

  if (input.id) {
    requireAdminRpcMatchingId(result, input.id, "Pricing tier plan save");
  } else {
    requireAdminRpcUuid(result, "Pricing tier plan save");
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






export async function assignCollectionToTierRpc(input: {
  collectionId: string;
  tierId: string;
}): Promise<void> {
  const result = await callAdminRpc<unknown>("admin_assign_collection_to_tier", {
    p_collection_id: input.collectionId,
    p_tier_id: input.tierId,
  });

  requireAdminRpcMatchingId(result, input.collectionId, "Collection tier assignment");
}

export async function unassignCollectionFromTierRpc(collectionId: string): Promise<void> {
  const result = await callAdminRpc<unknown>("admin_unassign_collection_from_tier", {
    p_collection_id: collectionId,
  });

  requireAdminRpcMatchingId(result, collectionId, "Collection tier removal");
}

export async function bulkAssignCollectionsToTierRpc<T>(input: {
  tierId: string;
  collectionIds: string[];
}): Promise<T> {
  const data = await callAdminRpc<unknown>("admin_bulk_assign_collections_to_tier", {
    p_tier_id: input.tierId,
    p_collection_ids: input.collectionIds,
  });
  const record = requireAdminRpcRecord(data, "Bulk collection tier assignment");

  if (record.ok !== true) {
    throw new Error("Bulk collection tier assignment returned invalid data");
  }

  const success = requireUuidArrayField(record, "success", "Bulk collection tier assignment");
  const failed = record.failed;

  if (!Array.isArray(failed) || failed.length !== 0 || success.length !== input.collectionIds.length) {
    throw new Error("Bulk collection tier assignment returned inconsistent results");
  }

  success.forEach((id, index) => {
    requireAdminRpcMatchingId(id, input.collectionIds[index], "Bulk collection tier assignment");
  });

  return record as unknown as T;
}


