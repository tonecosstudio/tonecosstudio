import { deskRpc } from "./desk-service";
import { isDeskExample } from "./example-mode";

/** Onde as peças de um estúdio ficam na loja. */
export const SHELVES = {
  destaque: "Aparece primeiro",
  normal: "Ordem normal",
  fim: "Aparece por último",
  fora: "Fora da loja",
} as const;
export type Shelf = keyof typeof SHELVES;

export const STUDIO_STYLES = {
  colecionavel: "Estátuas e bustos",
  miniatura: "Miniaturas de 32 mm",
} as const;
export type StudioStyle = keyof typeof STUDIO_STYLES;

export type Studio = {
  key: string;
  name: string;
  shelf: Shelf;
  style: StudioStyle;
  pieces: number;
};
export type StoreCategory = {
  slug: string;
  name: string;
  in_store: boolean;
  pieces: number;
};
export type Shelves = { studios: Studio[]; categories: StoreCategory[] };

/** Nomes de estúdio só existem no painel: a loja nunca os recebe. */
export async function loadShelves(): Promise<Shelves> {
  if (isDeskExample()) return { studios: [], categories: [] };
  return deskRpc<Shelves>("admin_catalog_shelves");
}

export async function saveStudio(studio: Studio) {
  await deskRpc("admin_set_catalog_studio", {
    p_key: studio.key,
    p_shelf: studio.shelf,
    p_style: studio.style,
  });
}

export async function saveCategory(slug: string, inStore: boolean) {
  await deskRpc("admin_set_catalog_category", {
    p_slug: slug,
    p_in_store: inStore,
  });
}

/** Liga ao estúdio as peças publicadas depois da última vez. */
export async function syncStudios() {
  return deskRpc<number>("admin_sync_catalog_studios");
}
