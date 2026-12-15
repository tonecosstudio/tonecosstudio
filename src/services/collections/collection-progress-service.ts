/**
 * Progresso de uma coleção por cliente — Minha Conta (Nova Home).
 *
 * Soma, só das próprias linhas do cliente, os
 * `collection_character_id` distintos com `status = 'delivered'` em
 * `subscription_deliveries` (plano/assinatura) E em
 * `standalone_purchases` (avulso). Contar só o plano subcontaria quem
 * comprou avulso; contar só o avulso subcontaria quem é assinante.
 *
 * Fontes (nada novo no banco, nenhum SQL aplicado aqui):
 * - coleção: `collections` por `slug` — visível ao cliente só quando
 *   `is_active = true` e `status = 'active'` (RLS
 *   `collections_select_public`);
 * - personagens da coleção: `collection_characters` — visível ao
 *   cliente só quando `is_catalog = true` (RLS "Anyone can view
 *   catalog items"); o total vem daqui, não da coluna
 *   `collections.total_characters`, que pode estar desatualizada;
 * - plano: `subscriptions` do próprio usuário + `subscription_deliveries`
 *   (RLS `subscription_deliveries_select_own`, via `subscriptions`);
 * - avulso: `standalone_purchases` do próprio usuário (RLS
 *   `standalone_purchases_select_own`).
 *
 * Falha fechada para `null` (o chamador mostra "a confirmar", nunca um
 * número inventado):
 * - coleção sem linha com o slug (ainda não criada no admin);
 * - coleção sem personagens cadastrados em `collection_characters`;
 * - qualquer erro de leitura (o chamador trata como `null`).
 *
 * Limites conhecidos:
 * - entregas antigas sem `collection_character_id` (só `character_id`
 *   ou `catalog_model_slug`) não entram na conta — não dá para mapear
 *   o personagem com certeza, e inventar o mapeamento seria pior;
 * - a coleção Akatsuki só existe se criada no admin com o slug fixo
 *   abaixo; os 12 nomes são curadoria da Tonecos e não constam do
 *   repo nem do briefing, por isso não há seed de personagens.
 */

import { supabase } from "@/integrations/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertCurrentUserId } from "@/services/auth/current-user";

const tonart = supabase as unknown as SupabaseClient;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;

/**
 * Slug fixo da coleção Akatsuki (escala 1/10, 12 personagens, preço
 * travado — SSOT 06/12/2026). A coleção precisa existir no admin com
 * este slug, `is_active = true` e `status = 'active'`; os 12
 * personagens precisam estar em `collection_characters` com
 * `is_catalog = true` para o cliente conseguir ler o progresso.
 * Seed (não aplicado) em
 * `supabase/migrations/20261209120000_tonart_akatsuki_collection_seed.sql`.
 */
export const AKATSUKI_COLLECTION_SLUG = "akatsuki";

/**
 * Peças da Akatsuki que rendem o emblema Guardião da coleção. Não há
 * fonte no banco para limiares por coleção (a tabela de níveis gerais
 * vive em `system_settings` via `coins-rules-service`); o limiar fica
 * nomeado aqui, ao lado do slug da coleção, em vez de literal nas
 * telas. O Mestre da coleção é a coleção completa: `akatsukiTotal`.
 */
export const AKATSUKI_GUARDIAN_MIN_OWNED = 6;

export type TonartCollectionProgress = {
  collectionId: string;
  collectionSlug: string;
  collectionName: string;
  /** Personagens cadastrados na coleção (fonte do total). */
  total: number;
  /** Personagens distintos com entrega confirmada (plano + avulso). */
  owned: number;
  ownedCharacterIds: string[];
};

function requireRecord(value: unknown, code: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(code);
  }
  return value as Record<string, unknown>;
}

function requireUuid(value: unknown, code: string): string {
  if (typeof value !== "string" || !UUID.test(value)) {
    throw new Error(code);
  }
  return value;
}

/** `collection_character_id` de cada linha; `null` quando a linha não tem. */
function collectCharacterIds(data: unknown): Array<string | null> {
  if (!Array.isArray(data)) return [];
  return data.map((raw: unknown) => {
    const row = requireRecord(raw, "tonart_collection_progress_invalid");
    return typeof row.collection_character_id === "string"
      ? row.collection_character_id
      : null;
  });
}

async function loadCollection(
  collectionSlug: string,
): Promise<{ id: string; name: string } | null> {
  const { data, error } = await tonart
    .from("collections")
    .select("id,name,slug")
    .eq("slug", collectionSlug)
    .eq("is_active", true)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  if (data == null) return null;
  const row = requireRecord(data, "tonart_collection_progress_invalid");
  return {
    id: requireUuid(row.id, "tonart_collection_progress_invalid"),
    name:
      typeof row.name === "string" && row.name.trim() !== ""
        ? row.name
        : collectionSlug,
  };
}

async function loadCharacterIds(collectionId: string): Promise<string[]> {
  const { data, error } = await tonart
    .from("collection_characters")
    .select("id")
    .eq("collection_id", collectionId)
    .limit(100);
  if (error) throw error;
  return (Array.isArray(data) ? data : []).map((raw: unknown) => {
    const row = requireRecord(raw, "tonart_collection_progress_invalid");
    return requireUuid(row.id, "tonart_collection_progress_invalid");
  });
}

async function loadMySubscriptionIds(
  userId: string,
  collectionId: string,
): Promise<string[]> {
  const { data, error } = await tonart
    .from("subscriptions")
    .select("id")
    .eq("user_id", userId)
    .eq("collection_id", collectionId)
    .limit(50);
  if (error) throw error;
  return (Array.isArray(data) ? data : []).map((raw: unknown) => {
    const row = requireRecord(raw, "tonart_collection_progress_invalid");
    return requireUuid(row.id, "tonart_collection_progress_invalid");
  });
}

/**
 * Progresso do cliente numa coleção, ou `null` quando a coleção ainda
 * não está configurada (sem linha com o slug ou sem personagens) — o
 * chamador mostra "a confirmar". Rejeita quando a leitura falha ou o
 * `userId` não é o usuário da sessão; o chamador trata a rejeição
 * como `null`.
 */
export async function listMyCollectionProgress(
  userId: string,
  collectionSlug: string,
): Promise<TonartCollectionProgress | null> {
  if (!SLUG.test(collectionSlug)) {
    throw new Error("tonart_collection_progress_input_invalid");
  }
  await assertCurrentUserId(userId);

  const collection = await loadCollection(collectionSlug);
  if (!collection) return null;

  const characterIds = await loadCharacterIds(collection.id);
  if (characterIds.length === 0) return null;
  const characterSet = new Set(characterIds);

  const subscriptionIds = await loadMySubscriptionIds(userId, collection.id);
  const delivered: Array<string | null> = [];
  if (subscriptionIds.length > 0) {
    const { data, error } = await tonart
      .from("subscription_deliveries")
      .select("collection_character_id")
      .in("subscription_id", subscriptionIds)
      .eq("status", "delivered")
      .limit(500);
    if (error) throw error;
    delivered.push(...collectCharacterIds(data));
  }
  const { data: standaloneData, error: standaloneError } = await tonart
    .from("standalone_purchases")
    .select("collection_character_id")
    .eq("user_id", userId)
    .eq("collection_id", collection.id)
    .eq("status", "delivered")
    .limit(500);
  if (standaloneError) throw standaloneError;
  delivered.push(...collectCharacterIds(standaloneData));

  const owned = new Set<string>();
  for (const characterId of delivered) {
    if (characterId !== null && characterSet.has(characterId)) {
      owned.add(characterId);
    }
  }
  return {
    collectionId: collection.id,
    collectionSlug,
    collectionName: collection.name,
    total: characterIds.length,
    owned: owned.size,
    ownedCharacterIds: [...owned].sort(),
  };
}
