import type {
  PublicCatalogGateway,
  PublicCatalogModel,
} from "@/services/catalog/public-catalog-gateway";
import { deskExample } from "./desk-example";
import { deskRpc } from "./desk-service";
import { isDeskExample } from "./example-mode";

export const MAX_FEATURED = 12;
const PAGE = 48;
export type CatalogRow = Pick<
  PublicCatalogModel,
  | "id"
  | "slug"
  | "code"
  | "name"
  | "franchise"
  | "coverStorageKey"
  | "imageCount"
> & {
  /** Por que a peça está oculta, quando alguém anotou. */
  hiddenReason?: string;
};
export type CatalogKind =
  | "all"
  | "hidden"
  | "no_cover"
  | "renamed"
  | "featured";
export type CatalogQuery = {
  kind: CatalogKind;
  search: string;
  category: string;
  franchise: string;
  cursor: string;
};
export type CatalogDeskPage = {
  rows: CatalogRow[];
  next: string | null;
  total: number | null;
};

type RawModel = {
  id: string;
  slug: string;
  code: string;
  name: string;
  franchise: string;
  cover_storage_key: string | null;
  image_count: number;
  hidden_reason?: string | null;
};
const toRow = (raw: RawModel): CatalogRow => ({
  id: raw.id,
  slug: raw.slug,
  code: raw.code,
  name: raw.name,
  franchise: raw.franchise,
  coverStorageKey: raw.cover_storage_key,
  imageCount: raw.image_count,
  hiddenReason: raw.hidden_reason ?? undefined,
});

/** A busca geral é a mesma do site; os outros recortes são do admin. */
export async function loadCatalogPage(
  gateway: PublicCatalogGateway,
  query: CatalogQuery,
  signal?: AbortSignal,
): Promise<CatalogDeskPage> {
  if (query.kind === "all") {
    const page = await gateway.listPage(
      {
        search: query.search || undefined,
        category: query.category || undefined,
        franchise: query.franchise || undefined,
        limit: PAGE,
        cursor: query.cursor || undefined,
      },
      signal,
    );
    return { rows: page.items, next: page.nextCursor, total: null };
  }
  if (isDeskExample()) {
    const { hidden, names, featured } = deskExample();
    const rows =
      query.kind === "hidden"
        ? [...hidden.values()]
        : query.kind === "featured"
          ? featured
          : query.kind === "renamed"
            ? (await gateway.listPage({ limit: PAGE }, signal)).items.filter(
                (item) => names.has(item.slug),
              )
            : [];
    const found = rows.filter((row) =>
      row.name.toLowerCase().includes(query.search.toLowerCase()),
    );
    return { rows: found, next: null, total: found.length };
  }
  if (query.kind === "featured") {
    const { items } = await deskRpc<{ items: RawModel[] }>(
      "public_catalog_featured",
    );
    return { rows: items.map(toRow), next: null, total: items.length };
  }
  const offset = Number(query.cursor || 0);
  const { items, total } = await deskRpc<{ items: RawModel[]; total: number }>(
    "admin_catalog_list",
    {
      p_kind: query.kind,
      p_query: query.search || null,
      p_offset: offset,
    },
  );
  return {
    rows: items.map(toRow),
    next:
      offset + items.length < total && items.length > 0
        ? String(offset + items.length)
        : null,
    total,
  };
}

export async function setModelVisible(row: CatalogRow, visible: boolean) {
  if (isDeskExample()) {
    const { hidden } = deskExample();
    if (visible) hidden.delete(row.slug);
    else hidden.set(row.slug, row);
    return;
  }
  await deskRpc("admin_set_catalog_visibility", {
    p_slug: row.slug,
    p_visible: visible,
  });
}

/** Nome vazio volta ao original. */
export async function renameModel(slug: string, name: string) {
  if (isDeskExample()) {
    if (name.trim()) deskExample().names.set(slug, name.trim());
    else deskExample().names.delete(slug);
    return;
  }
  await deskRpc("admin_rename_catalog_model", { p_slug: slug, p_name: name });
}

export async function saveFeatured(rows: CatalogRow[]) {
  if (rows.length > MAX_FEATURED) throw new Error("CATALOG_FEATURED_LIMIT");
  if (isDeskExample()) {
    deskExample().featured = rows;
    return;
  }
  await deskRpc("admin_set_catalog_featured", {
    p_slugs: rows.map((row) => row.slug),
  });
}
