import { supabase } from "@/integrations/supabase/client";
import { assertTonecosCommercialEnabled } from "@/config/tonecos-commercial-authority";
import type { CollectionPaymentMode } from "@/services/collector/collection-payment";
import { submitCollectionRequest } from "@/services/collector/collector-service";
import type { CollectionPlanView } from "@/services/payments/online-payment-service";
import type { RankLetter } from "@/services/collector/rank-points";
import {
  monthOf,
  type Collection,
  type CollectionItem,
  type Month,
} from "./collection-calendar";
import { collectionsExample } from "./collections-example";

type RpcClient = {
  rpc(
    name: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{
    data: unknown;
    error: { message: string; code?: string } | null;
  }>;
};
export async function collectionRpc<T>(
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await (supabase as unknown as RpcClient).rpc(
    name,
    args,
  );
  if (error)
    throw new Error(
      error.code === "PGRST202" ? "DESK_MIGRATION_MISSING" : error.message,
    );
  return data as T;
}

/** Enquanto o banco não tem o calendário, Akatsuki segue à venda com 12 espaços. */
const STANDARD: Collection = {
  id: "akatsuki",
  slug: "akatsuki",
  name: "Akatsuki",
  description: null,
  state: "open",
  launchMonth: null,
  scale: "1/10",
  accent: "A",
  cutoffDay: 10,
  prices: null,
  slotsLeft: null,
  items: Array.from({ length: 12 }, (_, index) => ({
    id: `akatsuki-${index + 1}`,
    position: index + 1,
    month: null,
    secret: false,
    hiddenNow: false,
    modelSlug: null,
    label: null,
    name: null,
    franchise: null,
    coverStorageKey: null,
  })),
};

/** O que o banco faz com um personagem em segredo, repetido no exemplo local. */
const mask = (item: CollectionItem): CollectionItem =>
  item.secret && !(item.month && item.month <= monthOf(new Date()))
    ? {
        ...item,
        hiddenNow: true,
        modelSlug: null,
        label: null,
        name: null,
        franchise: null,
        coverStorageKey: null,
      }
    : item;

export async function listCollections(): Promise<Collection[]> {
  const local = collectionsExample();
  if (!local) {
    try {
      return await collectionRpc<Collection[]>("public_collections");
    } catch {
      return [STANDARD];
    }
  }
  const order = ["open", "soon", "closed"];
  const taken = (id: string) =>
    new Set(
      local.deliveries
        .filter((entry) => entry.collectionId === id)
        .map((entry) => entry.subscriptionId),
    ).size;
  return structuredClone(
    local.collections
      .filter((item) => item.state !== "draft")
      .sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state))
      .map((item) => ({
        ...item,
        slotsLeft:
          item.subscriberLimit === null
            ? null
            : Math.max(0, item.subscriberLimit - taken(item.id)),
        items: item.items.map(mask),
      })),
  );
}

export type MyDelivery = {
  id: string;
  number: number;
  month: Month;
  status: string;
  trackingCode: string | null;
  paid: boolean;
  item: CollectionItem;
};
export type MyCollection = {
  id: string;
  collectionId: string;
  slug: string;
  name: string;
  accent: RankLetter;
  mode: CollectionPaymentMode;
  total: number;
  /** Frete já incluído no total. */
  shipping?: number;
  /** Nulo quando não há o que cobrar pelo site. */
  plan?: CollectionPlanView | null;
  deliveries: MyDelivery[];
};
export type MyCollections = {
  interests: string[];
  subscriptions: MyCollection[];
};

/** `null` quando o banco ainda não tem o calendário. */
export async function getMyCollections(): Promise<MyCollections | null> {
  const local = collectionsExample();
  if (!local) {
    try {
      return await collectionRpc<MyCollections>("get_my_collections");
    } catch (error) {
      if (error instanceof Error && error.message === "DESK_MIGRATION_MISSING")
        return null;
      throw error;
    }
  }
  const mine = local.deliveries.filter((entry) => entry.userId === "marina");
  return structuredClone({
    interests: [...local.interests],
    subscriptions: [...new Set(mine.map((entry) => entry.subscriptionId))].map(
      (id) => {
        const deliveries = mine.filter((entry) => entry.subscriptionId === id);
        const collection = local.collections.find(
          (item) => item.id === deliveries[0].collectionId,
        )!;
        return {
          id,
          collectionId: collection.id,
          slug: collection.slug,
          name: collection.name,
          accent: collection.accent,
          mode: deliveries[0].mode,
          total: deliveries[0].total,
          deliveries: deliveries.map((entry) => ({
            ...entry,
            item: mask(
              collection.items.find((item) => item.id === entry.itemId)!,
            ),
          })),
        };
      },
    ),
  });
}

export async function requestCollection(input: {
  collection: Collection;
  pieces: number;
  paymentMode: CollectionPaymentMode;
  shownTotal: number;
}) {
  const { collection, ...rest } = input;
  if (collectionsExample() || collection.id === STANDARD.id) {
    await submitCollectionRequest({
      collectionId: collection.id,
      collectionName: collection.name,
      ...rest,
    });
    return;
  }
  assertTonecosCommercialEnabled();
  await collectionRpc("request_collection", {
    p_collection_id: collection.id,
    p_pieces: input.pieces,
    p_payment_mode: input.paymentMode,
    p_shown_total: input.shownTotal,
  });
}

export async function setCollectionInterest(collectionId: string, on: boolean) {
  const local = collectionsExample();
  if (!local) {
    await collectionRpc("toggle_collection_interest", {
      p_collection_id: collectionId,
      p_on: on,
    });
    return;
  }
  const collection = local.collections.find((item) => item.id === collectionId);
  if (collection && on !== local.interests.has(collectionId))
    collection.interested += on ? 1 : -1;
  if (on) local.interests.add(collectionId);
  else local.interests.delete(collectionId);
}
