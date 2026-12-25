import type { RankLetter } from "@/services/collector/rank-points";

/** Mês no formato "2027-02". */
export type Month = string;
export type CollectionState = "draft" | "soon" | "open" | "closed";

export type CollectionItem = {
  id: string;
  position: number;
  month: Month | null;
  secret: boolean;
  /** Ainda é segredo para quem está vendo: vem sem nome nem foto. */
  hiddenNow: boolean;
  modelSlug: string | null;
  label: string | null;
  name: string | null;
  franchise: string | null;
  coverStorageKey: string | null;
};

export type Collection = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  state: CollectionState;
  launchMonth: Month | null;
  scale: string | null;
  accent: RankLetter;
  cutoffDay: number;
  /** Peças -> preço. `null` usa a tabela geral de planos. */
  prices: Record<string, number> | null;
  slotsLeft: number | null;
  items: CollectionItem[];
};

export const MAX_ITEMS = 12;
const MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/;
export const isMonth = (value: string) => MONTH.test(value);

export function addMonths(month: Month, count: number): Month {
  const [year, index] = month.split("-").map(Number);
  const total = year * 12 + index - 1 + count;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}
export const monthOf = (date: Date): Month =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

const format = (month: Month, options: Intl.DateTimeFormatOptions) => {
  const [year, index] = month.split("-").map(Number);
  return new Date(year, index - 1, 1).toLocaleDateString("pt-BR", options);
};
/** "fevereiro de 2027" */
export const monthLong = (month: Month) =>
  format(month, { month: "long", year: "numeric" });
/** "fevereiro" quando é do ano corrente; senão leva o ano. */
export const monthName = (month: Month, today = new Date()) =>
  month.startsWith(String(today.getFullYear()))
    ? format(month, { month: "long" })
    : monthLong(month);
/** "Fev 27" */
export const monthShort = (month: Month) => {
  const text = format(month, { month: "short" }).replace(".", "");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} ${month.slice(2, 4)}`;
};

/** Um personagem a cada `step` meses, a partir do lançamento. */
export const spreadMonths = (
  launch: Month,
  count: number,
  step: number,
): Month[] =>
  Array.from({ length: count }, (_, index) => addMonths(launch, index * step));

/**
 * Primeiro mês de quem assina hoje: até o dia limite entra no mês seguinte,
 * depois dele no outro. Nunca antes do lançamento.
 */
export function firstMonth(
  collection: Pick<Collection, "cutoffDay" | "launchMonth">,
  today = new Date(),
): Month {
  const next = addMonths(
    monthOf(today),
    today.getDate() <= collection.cutoffDay ? 1 : 2,
  );
  return collection.launchMonth && collection.launchMonth > next
    ? collection.launchMonth
    : next;
}
/** Último dia para entrar no mês mostrado por `firstMonth`. */
export function joinDeadline(
  collection: Pick<Collection, "cutoffDay" | "launchMonth">,
  today = new Date(),
): Date {
  const [year, index] = firstMonth(collection, today).split("-").map(Number);
  return new Date(year, index - 2, collection.cutoffDay);
}

export type ScheduledItem<T> = { item: T; month: Month };
/**
 * Peças de uma assinatura: segue o calendário a partir do primeiro mês. Quem
 * entra com a coleção andando recebe por último os personagens que já saíram.
 */
export function buildSchedule<
  T extends Pick<CollectionItem, "id" | "position" | "month">,
>(
  items: readonly T[],
  start: Month,
  pieces: number,
  skip: ReadonlySet<string> = new Set(),
): ScheduledItem<T>[] {
  const free = items
    .filter((item) => !skip.has(item.id))
    .sort((a, b) => a.position - b.position);
  const ahead = free
    .filter((item) => item.month !== null && item.month >= start)
    .sort(
      (a, b) => a.month!.localeCompare(b.month!) || a.position - b.position,
    );
  const rest = free.filter((item) => !ahead.includes(item));
  const schedule: ScheduledItem<T>[] = [];
  let next = start;
  for (const item of [...ahead, ...rest].slice(0, pieces)) {
    const month = item.month !== null && item.month >= next ? item.month : next;
    schedule.push({ item, month });
    next = addMonths(month, 1);
  }
  return schedule;
}

export type CollectionOffer = {
  pieces: number;
  price: number;
  bonusCoins: number;
};
/** Preço próprio da coleção vence a tabela geral. Só entram planos que cabem. */
export function collectionOffers(
  collection: Pick<Collection, "prices" | "items">,
  general: ReadonlyArray<{ pieces: number; price: number }>,
  bonusPerPiece: number,
): CollectionOffer[] {
  const source = collection.prices
    ? Object.entries(collection.prices).map(([pieces, price]) => ({
        pieces: Number(pieces),
        price,
      }))
    : general;
  return source
    .filter((plan) => plan.pieces <= collection.items.length)
    .sort((a, b) => a.pieces - b.pieces)
    .map(({ pieces, price }) => ({
      pieces,
      price,
      bonusCoins: pieces === 1 ? 0 : pieces * bonusPerPiece,
    }));
}

export const slugify = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-|-$/g, "");
