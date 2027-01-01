import type { CollectionPaymentMode } from "@/services/collector/collection-payment";
import { addExampleCoins } from "@/services/collector/account-example";
import {
  addExamplePiece,
  answerCollectionRequest,
  type AdminInbox,
} from "@/services/collector/collector-service";
import {
  addMonths,
  isMonth,
  slugify,
  type Collection,
  type CollectionItem,
  type Month,
} from "@/services/collections/collection-calendar";
import { collectionRpc } from "@/services/collections/collections-service";
import { collectionsExample } from "@/services/collections/collections-example";

export type DeskCollection = Collection & {
  subscriberLimit: number | null;
  subscribers: number;
  interested: number;
};
export type DeliveryStatus =
  | "scheduled"
  | "in_production"
  | "shipped"
  | "delivered";
export type DeskDelivery = {
  id: string;
  subscriptionId: string;
  collectionId: string;
  itemId: string;
  month: Month;
  number: number;
  pieces: number;
  status: DeliveryStatus;
  paid: boolean;
  trackingCode: string | null;
  /** Cobrança mensal automática em dia ou atrasada; nulo sem cobrança. */
  charge?: "active" | "late" | null;
  mode: CollectionPaymentMode;
  total: number;
  userId: string;
  customerName: string | null;
  customerEmail: string;
  whatsapp: string | null;
};
export const DELIVERY_STEPS: ReadonlyArray<{
  id: DeliveryStatus;
  label: string;
  action: string;
}> = [
  { id: "scheduled", label: "Agendada", action: "Voltar para agendada" },
  { id: "in_production", label: "Em produção", action: "Começar a produção" },
  { id: "shipped", label: "Enviada", action: "Marcar como enviada" },
  { id: "delivered", label: "Entregue", action: "Marcar como entregue" },
];

/** `null` quando o banco ainda não tem o calendário. */
export async function loadDeskCollections(): Promise<DeskCollection[] | null> {
  const local = collectionsExample();
  if (local) {
    return structuredClone(
      local.collections.map((item) => ({
        ...item,
        subscribers: new Set(
          local.deliveries
            .filter((entry) => entry.collectionId === item.id)
            .map((entry) => entry.subscriptionId),
        ).size,
      })),
    );
  }
  try {
    return await collectionRpc<DeskCollection[]>("admin_collections");
  } catch (error) {
    if (error instanceof Error && error.message === "DESK_MIGRATION_MISSING")
      return null;
    throw error;
  }
}

export const newItem = (
  position: number,
  month: Month | null,
  model?: Pick<
    CollectionItem,
    "modelSlug" | "name" | "franchise" | "coverStorageKey"
  >,
): CollectionItem => ({
  id: `novo-${crypto.randomUUID()}`,
  position,
  month,
  secret: false,
  hiddenNow: false,
  label: null,
  modelSlug: null,
  name: null,
  franchise: null,
  coverStorageKey: null,
  ...model,
});

export function newCollection(launch: Month): DeskCollection {
  return {
    id: "nova",
    slug: "",
    name: "",
    description: null,
    state: "draft",
    launchMonth: launch,
    scale: "1/10",
    accent: "B",
    cutoffDay: 10,
    prices: null,
    slotsLeft: null,
    subscriberLimit: null,
    subscribers: 0,
    interested: 0,
    items: Array.from({ length: 6 }, (_, index) =>
      newItem(index + 1, addMonths(launch, index)),
    ),
  };
}

/** O que falta para o cliente poder ver ou assinar. `null` quando está pronta. */
export function collectionProblem(collection: DeskCollection): string | null {
  if (!collection.name.trim()) return "Dê um nome à coleção.";
  if (!slugify(collection.slug || collection.name))
    return "O nome precisa ter letras ou números.";
  if (collection.items.length === 0)
    return "A coleção precisa de pelo menos um espaço.";
  if (
    !Number.isInteger(collection.cutoffDay) ||
    collection.cutoffDay < 1 ||
    collection.cutoffDay > 28
  )
    return "O dia limite vai de 1 a 28.";
  if (
    collection.subscriberLimit !== null &&
    (!Number.isInteger(collection.subscriberLimit) ||
      collection.subscriberLimit < 1)
  )
    return "O limite de assinantes precisa ser um número inteiro.";
  const prices = Object.entries(collection.prices ?? {});
  if (prices.some(([, price]) => !Number.isFinite(price) || price <= 0))
    return "Confira os preços da coleção.";
  if (prices.some(([pieces]) => Number(pieces) > collection.items.length))
    return "Há preço para mais peças do que a coleção tem.";
  if (
    collection.items.some((item) => item.month !== null && !isMonth(item.month))
  )
    return "Confira os meses do calendário.";
  const slugs = collection.items.flatMap((item) => item.modelSlug ?? []);
  if (new Set(slugs).size !== slugs.length)
    return "O mesmo modelo aparece em dois meses.";
  if (collection.state === "open") {
    const months = collection.items.flatMap((item) => item.month ?? []);
    if (months.length === 0) return null;
    if (new Set(months).size !== months.length)
      return "Dois personagens caíram no mesmo mês. Cada mês tem um só.";
  }
  return null;
}

export async function saveCollection(
  collection: DeskCollection,
): Promise<string> {
  const problem = collectionProblem(collection);
  if (problem) throw new Error(`Confira: ${problem}`);
  const slug = collection.slug || slugify(collection.name);
  const items = collection.items.map((item, index) => ({
    ...item,
    position: index + 1,
  }));
  const local = collectionsExample();
  if (local) {
    if (
      local.collections.some(
        (item) => item.slug === slug && item.id !== collection.id,
      )
    )
      throw new Error("COLLECTION_NAME_TAKEN");
    const id = collection.id === "nova" ? slug : collection.id;
    const { subscribers: _count, ...rest } = collection;
    const saved = structuredClone({
      ...rest,
      id,
      slug,
      items: items.map((item, index) =>
        item.id.startsWith("novo-")
          ? { ...item, id: `${id}-${local.nextId++}-${index}` }
          : item,
      ),
    });
    const at = local.collections.findIndex((item) => item.id === id);
    if (at < 0) local.collections.push(saved);
    else {
      const before = new Map(
        local.collections[at].items.map((item) => [item.id, item.month]),
      );
      for (const entry of local.deliveries) {
        const item = saved.items.find(
          (candidate) => candidate.id === entry.itemId,
        );
        if (
          item?.month &&
          entry.status === "scheduled" &&
          entry.month === before.get(entry.itemId)
        )
          entry.month = item.month;
      }
      local.collections[at] = saved;
    }
    return id;
  }
  return collectionRpc<string>("admin_save_collection", {
    p_id: collection.id === "nova" ? null : collection.id,
    p_data: {
      slug,
      name: collection.name.trim(),
      description: collection.description,
      state: collection.state,
      launchMonth: collection.launchMonth,
      scale: collection.scale,
      accent: collection.accent,
      cutoffDay: collection.cutoffDay,
      subscriberLimit: collection.subscriberLimit,
      prices: collection.prices,
      items: items.map((item) => ({
        id: item.id.startsWith("novo-") ? null : item.id,
        modelSlug: item.modelSlug,
        label: item.label,
        month: item.month,
        secret: item.secret,
      })),
    },
  });
}

/** Põe o modelo no primeiro espaço vazio, ou abre um espaço no fim. */
export function placeModels(
  collection: DeskCollection,
  models: ReadonlyArray<
    Pick<CollectionItem, "name" | "franchise" | "coverStorageKey"> & {
      slug: string;
    }
  >,
  limit: number,
): { collection: DeskCollection; added: number } {
  const items = [...collection.items];
  let added = 0;
  for (const model of models) {
    if (items.some((item) => item.modelSlug === model.slug)) continue;
    const data = {
      modelSlug: model.slug,
      name: model.name,
      franchise: model.franchise,
      coverStorageKey: model.coverStorageKey,
    };
    const empty = items.findIndex((item) => !item.modelSlug && !item.label);
    if (empty >= 0) items[empty] = { ...items[empty], ...data };
    else if (items.length < limit) {
      const last = items
        .flatMap((item) => item.month ?? [])
        .sort()
        .at(-1);
      items.push(
        newItem(
          items.length + 1,
          last ? addMonths(last, 1) : collection.launchMonth,
          data,
        ),
      );
    } else break;
    added += 1;
  }
  return { collection: { ...collection, items }, added };
}

export async function deleteCollection(id: string) {
  const local = collectionsExample();
  if (local) {
    local.collections = local.collections.filter((item) => item.id !== id);
    return;
  }
  await collectionRpc("admin_delete_collection", { p_id: id });
}

export async function startCollection(
  request: AdminInbox["requests"][number],
  schedule: Array<{ itemId: string; month: Month }>,
  shippingPerPiece = 0,
) {
  const local = collectionsExample();
  if (local) {
    const subscriptionId = `assinatura-${local.nextId++}`;
    schedule.forEach((entry, index) =>
      local.deliveries.push({
        id: `entrega-${local.nextId++}`,
        subscriptionId,
        collectionId: request.collectionId!,
        itemId: entry.itemId,
        month: entry.month,
        number: index + 1,
        pieces: request.pieces,
        status: "scheduled",
        paid: false,
        trackingCode: null,
        mode: request.paymentMode,
        total: request.shownTotal + shippingPerPiece * request.pieces,
        userId: "marina",
        customerName: request.customerName ?? "",
        customerEmail: request.customerEmail,
        whatsapp: "11900000000",
      }),
    );
    await answerCollectionRequest(request.id);
    return;
  }
  await collectionRpc("admin_start_collection", {
    p_request_id: request.id,
    p_schedule: schedule,
    p_shipping_per_piece: shippingPerPiece,
  });
}

export async function loadCollectionDeliveries(
  from: Month,
  to: Month,
): Promise<DeskDelivery[]> {
  const local = collectionsExample();
  if (local)
    return structuredClone(
      local.deliveries.filter(
        (entry) => entry.month >= from && entry.month <= to,
      ),
    );
  return collectionRpc<DeskDelivery[]>("admin_collection_deliveries", {
    p_from: `${from}-01`,
    p_to: `${to}-01`,
  });
}

export async function updateDeliveries(
  ids: string[],
  change: { status?: DeliveryStatus; paid?: boolean; trackingCode?: string },
) {
  const local = collectionsExample();
  if (local) {
    const chosen = local.deliveries.filter((entry) => ids.includes(entry.id));
    if (change.paid !== undefined) {
      const whole = new Set(
        chosen
          .filter((entry) => entry.mode === "full")
          .map((entry) => entry.subscriptionId),
      );
      for (const entry of local.deliveries)
        if (ids.includes(entry.id) || whole.has(entry.subscriptionId))
          entry.paid = change.paid;
    }
    if (
      (change.status === "shipped" || change.status === "delivered") &&
      chosen.some((entry) => !entry.paid)
    )
      throw new Error("COLLECTION_DELIVERY_UNPAID");
    for (const entry of chosen) {
      const collection = local.collections.find(
        (item) => item.id === entry.collectionId,
      )!;
      const name = collection.items.find(
        (item) => item.id === entry.itemId,
      )?.name;
      if (change.status && change.status !== "scheduled" && !name)
        throw new Error("COLLECTION_ITEM_UNDEFINED");
      if (change.trackingCode)
        entry.trackingCode = change.trackingCode.toUpperCase();
      if (
        change.status === "delivered" &&
        entry.status !== "delivered" &&
        entry.userId === "marina"
      ) {
        addExamplePiece(
          name!,
          Math.round(entry.total / entry.pieces),
          "collection",
        );
        addExampleCoins(
          10,
          `Bônus da coleção ${collection.name}, peça ${entry.number}`,
          "shipment_bonus",
        );
      }
      if (change.status) entry.status = change.status;
    }
    return;
  }
  await collectionRpc("admin_set_collection_deliveries", {
    p_ids: ids,
    p_status: change.status ?? null,
    p_paid: change.paid ?? null,
    p_tracking_code: change.trackingCode ?? null,
  });
}
