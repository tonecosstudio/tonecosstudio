import { LOCAL_SUPABASE_FALLBACK } from "@/config/supabase-environment";
import {
  addMonths,
  monthOf,
  spreadMonths,
  type Collection,
  type Month,
} from "./collection-calendar";

/** Coleções fictícias do ambiente local. Somem do build de produção. */
export type ExampleCollection = Collection & {
  subscriberLimit: number | null;
  interested: number;
};
export type ExampleDelivery = {
  id: string;
  subscriptionId: string;
  collectionId: string;
  itemId: string;
  month: Month;
  number: number;
  pieces: number;
  status: "scheduled" | "in_production" | "shipped" | "delivered";
  paid: boolean;
  trackingCode: string | null;
  mode: "monthly" | "full";
  total: number;
  userId: string;
  customerName: string;
  customerEmail: string;
  whatsapp: string;
};
type Slot = [slug: string, name: string, secret?: boolean] | null;

function make(
  id: string,
  name: string,
  first: Month,
  slots: Slot[],
  rest: Partial<ExampleCollection>,
): ExampleCollection {
  const months = spreadMonths(first, slots.length, 1);
  return {
    id,
    slug: id,
    name,
    description: null,
    state: "open",
    launchMonth: first,
    scale: "1/10",
    accent: "A",
    cutoffDay: 10,
    prices: null,
    slotsLeft: null,
    subscriberLimit: null,
    interested: 0,
    items: slots.map((slot, index) => ({
      id: `${id}-${index + 1}`,
      position: index + 1,
      month: months[index],
      secret: Boolean(slot?.[2]),
      hiddenNow: false,
      modelSlug: slot?.[0] ?? null,
      label: null,
      name: slot?.[1] ?? null,
      franchise: null,
      coverStorageKey: slot ? `media/${slot[0]}` : null,
    })),
    ...rest,
  };
}

function build() {
  const now = monthOf(new Date());
  const gotham = make(
    "noites-de-gotham",
    "Noites de Gotham",
    addMonths(now, -1),
    [
      ["asa", "Asa Noturna"],
      ["bane2", "Bane"],
      ["familia", "Batfamília"],
      ["bane1", "Bane, primeira versão"],
      ["duelo", "Bane e Batman", true],
      null,
    ],
    {
      accent: "B",
      subscriberLimit: 20,
      description: "Seis peças que contam a mesma noite, uma por mês.",
    },
  );
  const akatsuki = make(
    "akatsuki",
    "Akatsuki",
    addMonths(now, 2),
    Array.from({ length: 12 }, () => null),
    {
      description: "Doze membros, uma peça por vez.",
    },
  );
  const heroes = make(
    "lendas-dos-games",
    "Lendas dos games",
    addMonths(now, 4),
    [
      ["kratos", "Kratos 6 Diorama"],
      ["johnny", "Johnny Silverhand"],
      null,
      null,
      null,
      null,
    ],
    {
      state: "soon",
      accent: "D",
      interested: 7,
      description:
        "Protagonistas que marcaram uma geração, da mitologia ao neon.",
    },
  );
  const people = [
    ["marina", "Marina Oliveira"],
    ["rafael", "Rafael Souza"],
    ["bia", "Beatriz Lima"],
  ] as const;
  const deliveries = people.flatMap(([userId, customerName], person) => {
    const pieces = person === 1 ? 6 : 3;
    return gotham.items.slice(0, pieces).map(
      (item, index): ExampleDelivery => ({
        id: `entrega-${userId}-${index + 1}`,
        subscriptionId: `assinatura-${userId}`,
        collectionId: gotham.id,
        itemId: item.id,
        month: item.month!,
        number: index + 1,
        pieces,
        status:
          index === 0
            ? "delivered"
            : index === 1 && person === 0
              ? "in_production"
              : "scheduled",
        paid: person === 1 || index === 0 || (index === 1 && person === 0),
        trackingCode: null,
        mode: person === 1 ? "full" : "monthly",
        total: pieces === 6 ? 1350 : 750,
        userId,
        customerName,
        customerEmail: `${userId}@tonart.local`,
        whatsapp: "11900000000",
      }),
    );
  });
  return {
    collections: [gotham, akatsuki, heroes],
    deliveries,
    interests: new Set<string>(),
    nextId: 1,
  };
}
let state: ReturnType<typeof build> | null = null;
export const collectionsExample = () =>
  import.meta.env.DEV && LOCAL_SUPABASE_FALLBACK ? (state ??= build()) : null;
