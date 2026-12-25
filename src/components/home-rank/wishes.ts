import { useSyncExternalStore } from "react";
import type { PublicCatalogModel } from "@/services/catalog/public-catalog-gateway";

/**
 * Lista de desejos guardada neste aparelho. Só dados públicos do catálogo;
 * nada vai para a conta até existir uma tabela para isso.
 */
const KEY = "tonart:desejos:v1";
export const MAX_WISHES = 100;
const EMPTY: readonly PublicCatalogModel[] = [];
const listeners = new Set<() => void>();
let cache: readonly PublicCatalogModel[] | null = null;

function read(): readonly PublicCatalogModel[] {
  if (cache) return cache;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(saved)
      ? saved
          .filter(
            (item) =>
              typeof item?.id === "string" &&
              typeof item?.slug === "string" &&
              typeof item?.name === "string",
          )
          .slice(0, MAX_WISHES)
      : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

export function toggleWish(model: PublicCatalogModel) {
  const current = read();
  cache = current.some((item) => item.id === model.id)
    ? current.filter((item) => item.id !== model.id)
    : [model, ...current].slice(0, MAX_WISHES);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Sem armazenamento, a lista vale só nesta visita.
  }
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

export const useWishes = () =>
  useSyncExternalStore(subscribe, read, () => EMPTY);
