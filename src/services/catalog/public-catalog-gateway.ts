import {
  isApprovedPublicCover,
  isApprovedPublicMediaKey,
} from "./approved-public-renders";
import specialstlQuarantine from "./specialstl-quarantine.json";
import {
  canonicalTagsForModel,
  type CatalogTag,
  type CatalogTagKind,
} from "@/types/catalog-tags";
import {
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "@/config/supabase-environment";

/**
 * Read-only boundary for the canonical Tonecos catalog.
 *
 * Two transports share every decoder and validation in this module:
 * the Cloudflare Worker (D1/R2) via createPublicCatalogGateway, and the
 * Supabase public catalog (PostgREST RPCs) via
 * createSupabasePublicCatalogGateway. The owner decided on 2026-12-13 to
 * split the public catalog by function: catalog DATA (rows + RPCs) lives
 * in Supabase, while media objects stay on Cloudflare — both transports
 * resolve media/* keys against the same canonical Cloudflare media base,
 * so image URLs are identical either way and Supabase carries no image
 * storage or egress. The Worker remains the rollback path until the
 * owner retires it. No write path, token or implicit health preflight
 * on either transport.
 */
export type PublicCatalogModel = {
  id: string;
  slug: string;
  code: string;
  name: string;
  variantName: string;
  category: string;
  categorySlug: string;
  franchise: string;
  franchiseSlug: string;
  collection: string | null;
  folderPath: string | null;
  imageCount: number;
  galleryVersion: number;
  coverStorageKey: string | null;
  tags?: CatalogTag[];
  telegramPreview?: { pending: boolean; cover: string | null };
};

type PublicCatalogCategory = {
  id: string;
  label: string;
  count: number;
  coverStorageKey?: string | null;
};
type PublicCatalogFolder = {
  id: string;
  label: string;
  count: number;
  hasChildren: boolean;
  /** Missing on older Workers; null means the indexed lookup found no cover. */
  coverStorageKey?: string | null;
};
type PublicCatalogFolderPage = {
  current: { id: string; label: string; count: number } | null;
  trail: Array<{ id: string; label: string }>;
  items: PublicCatalogFolder[];
};
type PublicCatalogFolderFilters = {
  category: string;
  franchise: string;
  parent?: string;
};

type PublicCatalogFranchise = PublicCatalogCategory & {
  category: string;
};

type PublicCatalogFranchisePage = {
  items: PublicCatalogFranchise[];
  truncated: boolean;
};

type PublicCatalogFranchiseFilters = {
  category?: string;
  search?: string;
  limit?: number;
};

export type PublicCatalogDetail = PublicCatalogModel & {
  description: string | null;
  material: string | null;
  heightCm: number | null;
};

export type PublicCatalogPage = {
  items: PublicCatalogModel[];
  nextCursor: string | null;
};

/**
 * Level 1 of the grouped showcase (owner decision, 2026-12-21): one card
 * per CHARACTER. The table stores collected posts, not sculptures, so the
 * group key is the bridge key — normalized name plus franchise — because
 * name plus folder over-splits (the same character lives in several
 * folders) and the identities layer that should own this key links no
 * models yet. The representative is the group's first model under the
 * listing order (lower(name), id); its cover, tags and display name stand
 * for the group, and the counts describe the whole group, never just the
 * representative.
 */
export type PublicCatalogCharacterGroup = {
  normalizedName: string;
  franchiseSlug: string;
  modelCount: number;
  imageCount: number;
  representative: PublicCatalogModel;
};

export type PublicCatalogGroupedPage = {
  items: PublicCatalogCharacterGroup[];
  nextCursor: string | null;
  totalGroups: number;
  totalModels: number;
};

/** Level 2: the models of one character group, one card per model. */
export type PublicCatalogCharacterFilters = {
  name: string;
  franchiseSlug: string;
  cursor?: string;
  limit?: number;
};

export type PublicCatalogCharacterModelsPage = {
  items: PublicCatalogModel[];
  nextCursor: string | null;
  totalModels: number;
};

export type PublicCatalogImage = {
  id: string;
  role: "cover" | "gallery";
  width: number;
  height: number;
  bytes: number;
  mime: string;
  qualityScore: number;
  sourceSha256: string;
  variantKeys: {
    thumb: string | null;
    card: string | null;
    detail: string | null;
    original: string | null;
  };
};

export type PublicCatalogGalleryPage = {
  items: PublicCatalogImage[];
  nextCursor: string | null;
  total: number;
  version: number;
};
type PublicCatalogGalleryFilters = {
  version: number;
  cursor?: string;
  limit?: number;
  /** From the same published model detail, not an external index. */
  expectedTotal?: number;
  expectedCoverStorageKey?: string | null;
};
type PublicCatalogFilters = {
  category?: string;
  franchise?: string;
  folder?: string;
  characterId?: string;
  attributeId?: string;
  search?: string;
  globalSearch?: boolean;
  cursor?: string;
  limit?: number;
};

type CatalogWireModel = {
  id?: unknown;
  slug?: unknown;
  code?: unknown;
  name?: unknown;
  variant_name?: unknown;
  category?: unknown;
  category_slug?: unknown;
  franchise?: unknown;
  franchise_slug?: unknown;
  collection?: unknown;
  folder_path?: unknown;
  image_count?: unknown;
  gallery_version?: unknown;
  cover_storage_key?: unknown;
  description?: unknown;
  material?: unknown;
  height_cm?: unknown;
  tags?: unknown;
  telegram_preview?: unknown;
};

const PUBLIC_TAG_KINDS = new Set<CatalogTagKind>([
  "category",
  "franchise",
  "character",
  "publisher",
  "universe",
  "sign",
  "constellation",
]);

function decodeCatalogTags(value: unknown): CatalogTag[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("invalid_catalog_tags");
  return value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("invalid_catalog_tag");
    const tag = item as Record<string, unknown>;
    if (
      typeof tag.kind !== "string" ||
      !PUBLIC_TAG_KINDS.has(tag.kind as CatalogTagKind)
    )
      throw new Error("invalid_catalog_tag_kind");
    if (tag.provisional !== undefined && typeof tag.provisional !== "boolean")
      throw new Error("invalid_catalog_tag_status");
    return {
      kind: tag.kind as CatalogTagKind,
      id: requiredText(tag.id, "tag_id"),
      label: requiredText(tag.label, "tag_label"),
      slug: requiredText(tag.slug, "tag_slug"),
      ...(tag.provisional === true ? { provisional: true } : {}),
    };
  });
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`invalid_catalog_${field}`);
  }
  return value;
}

function optionalText(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new Error(`invalid_catalog_${field}`);
  return value;
}

function validateCatalogCursor(value: string | undefined, field: string): void {
  if (
    value !== undefined &&
    (typeof value !== "string" || !value || value.length > 2048)
  ) {
    throw new Error(field);
  }
}

/**
 * The public_catalog_* RPCs build cursors with PostgreSQL base64, which
 * wraps its output at 76 characters: a cursor anchored on a long model
 * name comes back with embedded newlines, and the RPCs then reject that
 * same cursor verbatim on the next call (SITE-CARGA-PROVA D1).
 * Whitespace is never significant in a base64 payload, so strip it at
 * this boundary — from cursors the transport returns and from cursors
 * callers hand back — instead of propagating a value the server will
 * refuse.
 */
function normalizeCatalogCursor(value: string): string {
  return value.replace(/\s+/g, "");
}

export function validCatalogSlug(value: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,239}$/.test(value);
}

export function validCatalogFolder(value: string): boolean {
  return (
    // The Worker rejects folder paths longer than 240 characters.
    value.length <= 240 &&
    !Array.from(value).some(
      (part) => part.charCodeAt(0) < 32 || part.charCodeAt(0) === 127,
    ) &&
    !value
      .split(String.fromCharCode(92))
      .join("/")
      .split("/")
      .some((part) => part === "." || part === "..")
  );
}

function wholeNumber(value: unknown, field: string): number {
  if (!Number.isInteger(value) || (value as number) < 0) {
    throw new Error(`invalid_catalog_${field}`);
  }
  return value as number;
}

function decodeModel(value: unknown): PublicCatalogModel {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("invalid_catalog_model");
  }
  const row = value as CatalogWireModel;
  const category = requiredText(row.category, "category");
  const categorySlug = requiredText(row.category_slug, "category_slug");
  const franchise = requiredText(row.franchise, "franchise");
  const franchiseSlug = requiredText(row.franchise_slug, "franchise_slug");
  let telegramPreview: PublicCatalogModel["telegramPreview"];
  if (row.telegram_preview !== undefined) {
    const preview = row.telegram_preview as {
      pending?: unknown;
      cover?: unknown;
    } | null;
    if (
      !preview ||
      typeof preview.pending !== "boolean" ||
      typeof row.id !== "string" ||
      !/^tg_[a-f0-9]{24}$/.test(row.id) ||
      (preview.cover !== null &&
        (typeof preview.cover !== "string" ||
          !new RegExp(
            "^/api/telegram-studios/" + row.id + "/media/[a-f0-9]{64}/thumb$",
          ).test(preview.cover)))
    ) {
      throw new Error("invalid_catalog_telegram_preview");
    }
    telegramPreview = {
      pending: preview.pending,
      cover: preview.cover as string | null,
    };
  }
  return {
    ...(telegramPreview ? { telegramPreview } : {}),
    id: requiredText(row.id, "id"),
    slug: requiredText(row.slug, "slug"),
    code: requiredText(row.code, "code"),
    name: requiredText(row.name, "name"),
    variantName: optionalText(row.variant_name, "variant_name") ?? "",
    category,
    categorySlug,
    franchise,
    franchiseSlug,
    collection: optionalText(row.collection, "collection"),
    folderPath: optionalText(row.folder_path, "folder_path"),
    imageCount: wholeNumber(row.image_count, "image_count"),
    galleryVersion: wholeNumber(row.gallery_version, "gallery_version"),
    coverStorageKey: optionalText(row.cover_storage_key, "cover_storage_key"),
    tags: canonicalTagsForModel(decodeCatalogTags(row.tags), {
      category,
      categorySlug,
      franchise,
      franchiseSlug,
    }),
  };
}

/**
 * Quarantine externally branded catalog media when the public metadata
 * itself identifies the source. No pixel scanning, hidden Worker calls,
 * destructive data edits or replacement photos are implied.
 *
 * An image whose branding exists only inside its pixels must be reviewed
 * separately before it can be called clean.
 */
const EXTERNAL_MEDIA_BRAND =
  /(?:^|[^a-z0-9])special[\s._-]*stl(?:\.com)?(?=$|[^a-z0-9])/i;

/**
 * One image was matched visually, pixel-for-pixel by subject/composition,
 * between the owner's SpecialSTL example and the actual public catalog cover
 * of Ace Duck (TMNT), on 2026-11-06. The API does not identify the watermark
 * in text metadata; quarantine by the model's exact published ID instead.
 * A product's creator logo/Patreon credit alone never belongs in this list.
 * Do not remove this entry without a verified replacement and permission.
 */
// A single, reviewable data file holds every confirmed SpecialSTL ID.
// Batch decisions update data once, not application logic per photograph.
const CONFIRMED_SPECIALSTL_MODEL_IDS = new Set(
  specialstlQuarantine.confirmed.map((entry) => entry.modelId),
);

/**
 * A creator's own logo, signature or Patreon credit is not evidence of
 * unauthorized redistribution. Only explicitly identified redistribution
 * branding is blocked by the metadata rules below. Never quarantine a
 * product merely because its artwork credits a sculptor or studio.
 */
function hasRestrictedExternalBrand(value: string | null | undefined): boolean {
  return typeof value === "string" && EXTERNAL_MEDIA_BRAND.test(value);
}

function isPubliclyEligibleCatalogModel(model: PublicCatalogModel): boolean {
  return (
    (!CONFIRMED_SPECIALSTL_MODEL_IDS.has(model.id) ||
      isApprovedPublicCover(model)) &&
    ![
      model.slug,
      model.code,
      model.name,
      model.variantName,
      model.category,
      model.categorySlug,
      model.franchise,
      model.franchiseSlug,
      model.collection,
      model.folderPath,
      model.coverStorageKey,
    ].some(hasRestrictedExternalBrand)
  );
}

/**
 * Same-origin Cloudflare Pages calls may carry the browser's own Access cookie.
 * Cross-origin catalog origins must never receive session credentials.
 */
export function resolveCatalogFetchCredentials(
  catalogOrigin: string,
  siteOrigin?: string,
): RequestCredentials {
  return siteOrigin && siteOrigin === catalogOrigin ? "same-origin" : "omit";
}

/**
 * Probe one byte of a specifically approved public media URL, on demand.
 * Uses the existing first-party catalog gateway and validated Range proxy.
 * Never downloads the full R2 object or accepts a third-party/redirect URL.
 */
export async function probeCanonicalCatalogMediaByte(
  baseUrl: string,
  approvedMediaUrl: string | null,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<void> {
  if (!approvedMediaUrl) throw new Error("catalog_media_probe_url_missing");
  const base = new URL(baseUrl);
  const url = new URL(approvedMediaUrl);
  if (
    base.protocol !== "https:" ||
    url.origin !== base.origin ||
    !url.href.startsWith(base.href + "media/") ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new Error("catalog_media_probe_url_invalid");
  }
  const response = await fetcher(url.toString(), {
    method: "GET",
    headers: {
      Range: "bytes=0-0",
      Accept: "image/webp,image/avif,image/png,image/jpeg",
    },
    credentials: "omit",
    redirect: "error",
    signal,
  });
  const reader = response.body?.getReader();
  try {
    const range = response.headers.get("Content-Range");
    const mime = response.headers.get("Content-Type");
    if (
      response.status !== 206 ||
      !range ||
      !/^bytes 0-0\/[1-9][0-9]*$/.test(range) ||
      !mime ||
      !/^image\/(?:webp|avif|png|jpeg)(?:;|$)/i.test(mime) ||
      !reader
    ) {
      throw new Error("catalog_media_probe_invalid_response");
    }
    const chunk = await reader.read();
    if (chunk.done || chunk.value?.byteLength !== 1) {
      throw new Error("catalog_media_probe_invalid_body");
    }
  } finally {
    // Even if the server ignores Range, do not consume or buffer a full image.
    if (reader) await reader.cancel().catch(() => undefined);
    else await response.body?.cancel().catch(() => undefined);
  }
}

/**
 * The grids address the light variant of a cover; the canonical key
 * (card) remains the one highlights and headers use. Single source for
 * the key rule: the grid cards and the /modelos critical-path preload
 * must resolve the exact same URL or the preload warms a file the page
 * never asks for.
 */
export function thumbCoverKey(key: string | null): string | null {
  return key && key.endsWith("/card.webp")
    ? key.slice(0, -"card.webp".length) + "thumb.webp"
    : key;
}

/**
 * Validates an untrusted catalog media key and returns its encoded route.
 * Shared by both transports: media/* keys are only ever resolved against
 * the canonical Cloudflare media base (the Worker/Pages proxy), never
 * arbitrary API routes and never a Supabase Storage bucket.
 */
function encodeCatalogMediaRoute(key: string | null): string | null {
  if (!key?.startsWith("media/") || hasRestrictedExternalBrand(key))
    return null;
  const segments = key.split("/");
  if (
    CONFIRMED_SPECIALSTL_MODEL_IDS.has(segments[1] ?? "") &&
    !isApprovedPublicMediaKey(key)
  )
    return null;
  if (
    segments.length < 2 ||
    segments.length > 17 ||
    segments
      .slice(1)
      .some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          /[:?#%\\]/.test(part) ||
          Array.from(part).some(
            (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
          ),
      )
  )
    return null;
  try {
    // encodeURIComponent leaves !'()* raw; media paths permit only
    // unreserved characters and valid percent-escaped bytes.
    const encoded = segments.map((part) =>
      encodeURIComponent(part).replace(
        /[!'()*]/g,
        (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase(),
      ),
    );
    if (encoded.some((part) => part.length > 256)) return null;
    return encoded.join("/");
  } catch {
    // URI encoding rejects malformed Unicode rather than crashing a view.
    return null;
  }
}

export function createPublicCatalogGateway(
  baseUrl: string,
  fetcher: typeof fetch,
) {
  // A base URL is an explicit deployment setting, never inferred from old
  // ordax.com.br defaults or synthesized from a user-entered search term.
  let base: URL;
  try {
    const raw = baseUrl.trim();
    if (!raw) throw new Error("invalid_origin");
    base = new URL(raw.endsWith("/") ? raw : `${raw}/`);
    if (base.username || base.password || base.search || base.hash) {
      throw new Error("invalid_origin");
    }
    const localDevelopmentProxy =
      import.meta.env.DEV &&
      typeof window !== "undefined" &&
      base.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(base.hostname) &&
      base.pathname === "/catalogo-api/" &&
      base.origin === window.location.origin;
    if (base.protocol !== "https:" && !localDevelopmentProxy) {
      throw new Error("invalid_origin");
    }
  } catch {
    throw new Error("catalog_endpoint_not_configured");
  }

  if (
    base.hostname === "ordax.com.br" ||
    base.hostname === "www.ordax.com.br"
  ) {
    throw new Error("catalog_endpoint_not_configured");
  }

  const credentials = resolveCatalogFetchCredentials(
    base.origin,
    typeof window === "undefined" ? undefined : window.location.origin,
  );

  async function read(
    path: string | URL,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const response = await fetcher(new URL(path, base).toString(), {
      method: "GET",
      credentials,
      headers: { Accept: "application/json" },
      signal,
    });
    if (!response.ok)
      throw new Error(`catalog_request_failed_${response.status}`);
    return response.json() as Promise<unknown>;
  }

  const mediaUrl = (key: string | null): string | null => {
    const route = encodeCatalogMediaRoute(key);
    if (!route) return null;
    if (base.pathname.length + route.length > 4096) return null;
    return new URL(route, base).toString();
  };
  return buildPublicCatalogGateway(read, mediaUrl);
}

export type PublicCatalogGateway = ReturnType<
  typeof buildPublicCatalogGateway
>;

function buildPublicCatalogGateway(
  read: (path: string | URL, signal?: AbortSignal) => Promise<unknown>,
  mediaUrl: (key: string | null) => string | null,
) {
  return {
    mediaUrl,

    async listCategories(
      signal?: AbortSignal,
    ): Promise<PublicCatalogCategory[]> {
      const result = await read("api/categories", signal);
      if (!result || typeof result !== "object" || Array.isArray(result)) {
        throw new Error("invalid_catalog_categories");
      }
      const { items } = result as { items?: unknown };
      if (!Array.isArray(items) || items.length > 100) {
        throw new Error("invalid_catalog_categories");
      }
      const seen = new Set<string>();
      return items.map((value: unknown) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
          throw new Error("invalid_catalog_category");
        }
        const category = value as {
          id?: unknown;
          label?: unknown;
          count?: unknown;
          cover_storage_key?: unknown;
        };
        const id = requiredText(category.id, "category_id");
        if (!validCatalogSlug(id)) {
          throw new Error("invalid_catalog_category_id");
        }
        if (seen.has(id)) throw new Error("duplicate_catalog_category");
        seen.add(id);
        return {
          id,
          label: requiredText(category.label, "category_label"),
          count: wholeNumber(category.count, "category_count"),
          ...(category.cover_storage_key === undefined
            ? {}
            : {
                coverStorageKey: optionalText(
                  category.cover_storage_key,
                  "category_cover_key",
                ),
              }),
        };
      });
    },

    async listFranchises(
      filters: PublicCatalogFranchiseFilters = {},
      signal?: AbortSignal,
    ): Promise<PublicCatalogFranchisePage> {
      const query = filters.search?.trim();
      if (
        query &&
        (Array.from(query).length < 3 || Array.from(query).length > 80)
      ) {
        throw new Error("catalog_franchise_search_length_invalid");
      }
      if (filters.category && !validCatalogSlug(filters.category)) {
        throw new Error("catalog_franchise_category_invalid");
      }
      const limit = filters.limit ?? 24;
      if (!Number.isInteger(limit) || limit < 1 || limit > 48) {
        throw new Error("catalog_franchise_limit_invalid");
      }
      const params = new URLSearchParams();
      if (filters.category) params.set("category", filters.category);
      if (query) params.set("q", query);
      params.set("limit", String(limit));

      const payload = await read("api/franchises?" + params.toString(), signal);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("invalid_catalog_franchises");
      }
      const { items, truncated } = payload as {
        items?: unknown;
        truncated?: unknown;
      };
      if (
        !Array.isArray(items) ||
        items.length > limit ||
        typeof truncated !== "boolean"
      ) {
        throw new Error("invalid_catalog_franchises");
      }
      const seen = new Set<string>();
      return {
        items: items.map((value: unknown): PublicCatalogFranchise => {
          if (!value || typeof value !== "object" || Array.isArray(value)) {
            throw new Error("invalid_catalog_franchise");
          }
          const row = value as {
            id?: unknown;
            label?: unknown;
            count?: unknown;
            category?: unknown;
            cover_storage_key?: unknown;
          };
          const franchise = {
            id: requiredText(row.id, "franchise_id"),
            label: requiredText(row.label, "franchise_label"),
            count: wholeNumber(row.count, "franchise_count"),
            category: requiredText(row.category, "franchise_category"),
            ...(row.cover_storage_key === undefined
              ? {}
              : {
                  coverStorageKey: optionalText(
                    row.cover_storage_key,
                    "franchise_cover_key",
                  ),
                }),
          };
          if (!validCatalogSlug(franchise.id)) {
            throw new Error("invalid_catalog_franchise_id");
          }
          if (!validCatalogSlug(franchise.category)) {
            throw new Error("invalid_catalog_franchise_category");
          }
          if (filters.category && franchise.category !== filters.category) {
            throw new Error("invalid_catalog_franchise_category");
          }
          const identity = franchise.category + "/" + franchise.id;
          if (seen.has(identity)) {
            throw new Error("duplicate_catalog_franchise");
          }
          seen.add(identity);
          return franchise;
        }),
        truncated,
      };
    },

    async listFolders(
      filters: PublicCatalogFolderFilters,
      signal?: AbortSignal,
    ): Promise<PublicCatalogFolderPage> {
      if (
        !validCatalogSlug(filters.category) ||
        !validCatalogSlug(filters.franchise)
      ) {
        throw new Error("catalog_folder_scope_invalid");
      }
      const parent = filters.parent ?? "";
      if (typeof parent !== "string" || !validCatalogFolder(parent)) {
        throw new Error("catalog_folder_path_invalid");
      }
      const params = new URLSearchParams();
      params.set("category", filters.category);
      params.set("franchise", filters.franchise);
      if (parent) params.set("parent", parent);
      const payload = await read("api/folders?" + params.toString(), signal);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("invalid_catalog_folders");
      }
      const data = payload as {
        current?: unknown;
        trail?: unknown;
        items?: unknown;
      };
      if (
        !Array.isArray(data.trail) ||
        data.trail.length > 24 ||
        !Array.isArray(data.items) ||
        data.items.length > 256
      ) {
        throw new Error("invalid_catalog_folder_page");
      }
      const decodePath = (input: unknown, field: string): string => {
        const value = requiredText(input, field);
        if (!validCatalogFolder(value)) {
          throw new Error("invalid_catalog_folder_path");
        }
        return value;
      };
      const decodeTrail = (value: unknown) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
          throw new Error("invalid_catalog_folder_trail");
        }
        const row = value as { id?: unknown; label?: unknown };
        return {
          id: decodePath(row.id, "folder_trail_id"),
          label: requiredText(row.label, "folder_trail_label"),
        };
      };
      let current: PublicCatalogFolderPage["current"] = null;
      if (data.current !== null && data.current !== undefined) {
        if (typeof data.current !== "object" || Array.isArray(data.current)) {
          throw new Error("invalid_catalog_folder_current");
        }
        const row = data.current as {
          id?: unknown;
          label?: unknown;
          count?: unknown;
        };
        current = {
          id: decodePath(row.id, "folder_current_id"),
          label: requiredText(row.label, "folder_current_label"),
          count: wholeNumber(row.count, "folder_current_count"),
        };
      }
      if ((parent && current?.id !== parent) || (!parent && current !== null)) {
        throw new Error("catalog_folder_parent_mismatch");
      }
      const trail = data.trail.map(decodeTrail);
      if (
        (parent &&
          (trail.length === 0 || trail[trail.length - 1].id !== parent)) ||
        (!parent && trail.length > 0)
      ) {
        throw new Error("catalog_folder_trail_mismatch");
      }
      const seen = new Set<string>();
      const items = data.items.map((value: unknown): PublicCatalogFolder => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
          throw new Error("invalid_catalog_folder");
        }
        const row = value as {
          id?: unknown;
          label?: unknown;
          count?: unknown;
          hasChildren?: unknown;
          cover_storage_key?: unknown;
        };
        const id = decodePath(row.id, "folder_id");
        if (seen.has(id)) throw new Error("duplicate_catalog_folder");
        seen.add(id);
        if (parent && !id.startsWith(parent + "/")) {
          throw new Error("catalog_folder_child_outside_parent");
        }
        if (typeof row.hasChildren !== "boolean") {
          throw new Error("invalid_catalog_folder_has_children");
        }
        return {
          id,
          label: requiredText(row.label, "folder_label"),
          count: wholeNumber(row.count, "folder_count"),
          hasChildren: row.hasChildren,
          ...(row.cover_storage_key === undefined
            ? {}
            : {
                coverStorageKey: optionalText(
                  row.cover_storage_key,
                  "folder_cover_key",
                ),
              }),
        };
      });
      return { current, trail, items };
    },

    async getModel(
      slug: string,
      signal?: AbortSignal,
    ): Promise<PublicCatalogDetail> {
      if (!validCatalogSlug(slug)) throw new Error("invalid_catalog_slug");
      const result = await read(
        `api/models/${encodeURIComponent(slug)}`,
        signal,
      );
      const model = decodeModel(result);
      if (model.slug !== slug) throw new Error("invalid_catalog_model_slug");
      if (!isPubliclyEligibleCatalogModel(model)) {
        throw new Error("catalog_model_media_restricted");
      }
      const row = result as CatalogWireModel;
      if (
        row.height_cm !== null &&
        row.height_cm !== undefined &&
        (typeof row.height_cm !== "number" ||
          !Number.isFinite(row.height_cm) ||
          row.height_cm < 0)
      ) {
        throw new Error("invalid_catalog_height");
      }
      return {
        ...model,
        description: optionalText(row.description, "description"),
        material: optionalText(row.material, "material"),
        heightCm: (row.height_cm as number | null) ?? null,
      };
    },

    async listGallery(
      slug: string,
      filters: PublicCatalogGalleryFilters,
      signal?: AbortSignal,
    ): Promise<PublicCatalogGalleryPage> {
      if (!validCatalogSlug(slug)) throw new Error("invalid_catalog_slug");
      if (!Number.isInteger(filters.version) || filters.version < 1)
        throw new Error("catalog_gallery_version_invalid");
      const limit = filters.limit ?? 24;
      if (!Number.isInteger(limit) || limit < 1 || limit > 60)
        throw new Error("catalog_gallery_limit_invalid");
      const cursor =
        filters.cursor === undefined
          ? undefined
          : normalizeCatalogCursor(filters.cursor);
      validateCatalogCursor(cursor, "catalog_gallery_cursor_invalid");
      const params = new URLSearchParams();
      params.set("limit", String(limit));
      params.set("v", String(filters.version));
      if (cursor) params.set("cursor", cursor);
      const payload = await read(
        "api/models/" +
          encodeURIComponent(slug) +
          "/images?" +
          params.toString(),
        signal,
      );
      if (!payload || typeof payload !== "object" || Array.isArray(payload))
        throw new Error("invalid_catalog_gallery");
      const row = payload as {
        items?: unknown;
        nextCursor?: unknown;
        total?: unknown;
        version?: unknown;
      };
      if (!Array.isArray(row.items) || row.items.length > limit)
        throw new Error("invalid_catalog_gallery_items");
      const total = wholeNumber(row.total, "gallery_total");
      const version = wholeNumber(row.version, "gallery_version");
      if (version !== filters.version)
        throw new Error("catalog_gallery_version_mismatch");
      if (
        filters.expectedTotal !== undefined &&
        (!Number.isSafeInteger(filters.expectedTotal) ||
          filters.expectedTotal < 1 ||
          total !== filters.expectedTotal)
      ) {
        throw new Error("catalog_gallery_count_mismatch");
      }
      if (row.items.length > total) {
        throw new Error("catalog_gallery_count_mismatch");
      }
      const nextCursor =
        typeof row.nextCursor === "string"
          ? normalizeCatalogCursor(row.nextCursor)
          : row.nextCursor;
      if (
        nextCursor !== null &&
        nextCursor !== undefined &&
        (typeof nextCursor !== "string" ||
          !nextCursor ||
          nextCursor.length > 2048)
      )
        throw new Error("invalid_catalog_gallery_cursor");
      if (
        nextCursor &&
        (nextCursor === cursor || row.items.length === 0)
      ) {
        throw new Error("invalid_catalog_gallery_cursor");
      }
      const items = row.items.map((value: unknown): PublicCatalogImage => {
        if (!value || typeof value !== "object" || Array.isArray(value))
          throw new Error("invalid_catalog_gallery_image");
        const image = value as {
          id?: unknown;
          role?: unknown;
          width?: unknown;
          height?: unknown;
          bytes?: unknown;
          mime?: unknown;
          qualityScore?: unknown;
          sourceSha256?: unknown;
          variantKeys?: unknown;
        };
        if (image.role !== "cover" && image.role !== "gallery")
          throw new Error("invalid_catalog_gallery_role");
        if (
          typeof image.qualityScore !== "number" ||
          !Number.isFinite(image.qualityScore)
        )
          throw new Error("invalid_catalog_gallery_quality");
        if (
          !image.variantKeys ||
          typeof image.variantKeys !== "object" ||
          Array.isArray(image.variantKeys)
        )
          throw new Error("invalid_catalog_gallery_variants");
        const variants = image.variantKeys as {
          thumb?: unknown;
          card?: unknown;
          detail?: unknown;
          original?: unknown;
        };
        return {
          id: requiredText(image.id, "gallery_image_id"),
          role: image.role,
          width: wholeNumber(image.width, "gallery_width"),
          height: wholeNumber(image.height, "gallery_height"),
          bytes: wholeNumber(image.bytes, "gallery_bytes"),
          mime: requiredText(image.mime, "gallery_mime"),
          qualityScore: image.qualityScore,
          sourceSha256: requiredText(
            image.sourceSha256,
            "gallery_source_sha256",
          ),
          variantKeys: {
            thumb: optionalText(variants.thumb, "gallery_thumb"),
            card: optionalText(variants.card, "gallery_card"),
            detail: optionalText(variants.detail, "gallery_detail"),
            original: optionalText(variants.original, "gallery_original"),
          },
        };
      });
      const seenImages = new Set<string>();
      for (const image of items) {
        if (seenImages.has(image.id)) {
          throw new Error("duplicate_catalog_gallery_image");
        }
        seenImages.add(image.id);
      }
      if (
        !cursor &&
        filters.expectedCoverStorageKey !== undefined &&
        (!filters.expectedCoverStorageKey ||
          items.length === 0 ||
          items[0].role !== "cover" ||
          items[0].variantKeys.card !== filters.expectedCoverStorageKey)
      ) {
        throw new Error("catalog_gallery_cover_mismatch");
      }
      return {
        items,
        nextCursor: (nextCursor as string | null | undefined) ?? null,
        total,
        version,
      };
    },
    // Recent publications use the existing indexed Worker route, never a
    // full catalog scan or a client-side sort over paginated pages.
    async listRecent(
      limit = 6,
      signal?: AbortSignal,
    ): Promise<PublicCatalogModel[]> {
      if (!Number.isInteger(limit) || limit < 1 || limit > 24) {
        throw new Error("catalog_recent_limit_invalid");
      }
      const result = await read("api/recent?limit=" + limit, signal);
      if (!result || typeof result !== "object" || Array.isArray(result)) {
        throw new Error("invalid_catalog_recent");
      }
      const { items } = result as { items?: unknown };
      if (!Array.isArray(items) || items.length > limit) {
        throw new Error("invalid_catalog_recent_items");
      }
      const seen = new Set<string>();
      return items
        .map((value: unknown) => {
          const model = decodeModel(value);
          if (!validCatalogSlug(model.slug)) {
            throw new Error("invalid_catalog_recent_slug");
          }
          if (seen.has(model.id)) {
            throw new Error("duplicate_catalog_recent_model");
          }
          seen.add(model.id);
          return model;
        })
        .filter(isPubliclyEligibleCatalogModel);
    },
    async listPage(
      filters: PublicCatalogFilters = {},
      signal?: AbortSignal,
    ): Promise<PublicCatalogPage> {
      const params = new URLSearchParams();
      const query = filters.search?.trim();
      if (
        query &&
        (Array.from(query).length < 3 || Array.from(query).length > 80)
      ) {
        throw new Error("catalog_search_length_invalid");
      }
      if (
        filters.category &&
        filters.category !== "all" &&
        !validCatalogSlug(filters.category)
      ) {
        throw new Error("catalog_category_invalid");
      }
      if (filters.franchise && !validCatalogSlug(filters.franchise)) {
        throw new Error("catalog_franchise_invalid");
      }
      if (filters.folder && !validCatalogFolder(filters.folder)) {
        throw new Error("catalog_folder_invalid");
      }
      if (filters.folder && (!filters.category || !filters.franchise)) {
        throw new Error("catalog_folder_requires_scope");
      }
      for (const [value, field] of [
        [filters.characterId, "catalog_character_id_invalid"],
        [filters.attributeId, "catalog_attribute_id_invalid"],
      ] as const) {
        if (value && !/^[A-Za-z0-9_-]{3,100}$/.test(value))
          throw new Error(field);
      }
      const limit = filters.limit ?? 24;
      if (!Number.isInteger(limit) || limit < 1 || limit > 60) {
        throw new Error("catalog_limit_invalid");
      }
      const cursor =
        filters.cursor === undefined
          ? undefined
          : normalizeCatalogCursor(filters.cursor);
      validateCatalogCursor(cursor, "catalog_cursor_invalid");
      params.set("limit", String(limit));
      if (filters.category && filters.category !== "all")
        params.set("category", filters.category);
      if (filters.franchise) params.set("franchise", filters.franchise);
      if (filters.characterId) params.set("character_id", filters.characterId);
      if (filters.attributeId) params.set("attribute_id", filters.attributeId);
      if (filters.folder) params.set("folder", filters.folder);
      if (query) params.set("q", query);
      if (filters.globalSearch) {
        params.set("scope", "all");
      }
      if (cursor) params.set("cursor", cursor);

      const payload = await read("api/catalog?" + params.toString(), signal);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("invalid_catalog_page");
      }
      const { items, nextCursor: rawNextCursor } = payload as {
        items?: unknown;
        nextCursor?: unknown;
      };
      if (!Array.isArray(items) || items.length > limit) {
        throw new Error("invalid_catalog_page_items");
      }
      const nextCursor =
        typeof rawNextCursor === "string"
          ? normalizeCatalogCursor(rawNextCursor)
          : rawNextCursor;
      if (
        nextCursor !== null &&
        nextCursor !== undefined &&
        (typeof nextCursor !== "string" ||
          !nextCursor ||
          nextCursor.length > 2048)
      ) {
        throw new Error("invalid_catalog_page_cursor");
      }
      if (nextCursor && (nextCursor === cursor || items.length === 0)) {
        throw new Error("invalid_catalog_page_cursor");
      }
      const seen = new Set<string>();
      const models = items.map((item: unknown) => {
        const model = decodeModel(item);
        if (seen.has(model.id)) throw new Error("duplicate_catalog_model_id");
        seen.add(model.id);
        return model;
      });
      return {
        items: models.filter(isPubliclyEligibleCatalogModel),
        nextCursor: (nextCursor as string | null | undefined) ?? null,
      };
    },

    async listGroupedPage(
      filters: PublicCatalogFilters = {},
      signal?: AbortSignal,
    ): Promise<PublicCatalogGroupedPage> {
      const params = new URLSearchParams();
      const query = filters.search?.trim();
      if (
        query &&
        (Array.from(query).length < 3 || Array.from(query).length > 80)
      ) {
        throw new Error("catalog_search_length_invalid");
      }
      if (
        filters.category &&
        filters.category !== "all" &&
        !validCatalogSlug(filters.category)
      ) {
        throw new Error("catalog_category_invalid");
      }
      if (filters.franchise && !validCatalogSlug(filters.franchise)) {
        throw new Error("catalog_franchise_invalid");
      }
      if (filters.folder && !validCatalogFolder(filters.folder)) {
        throw new Error("catalog_folder_invalid");
      }
      if (filters.folder && (!filters.category || !filters.franchise)) {
        throw new Error("catalog_folder_requires_scope");
      }
      for (const [value, field] of [
        [filters.characterId, "catalog_character_id_invalid"],
        [filters.attributeId, "catalog_attribute_id_invalid"],
      ] as const) {
        if (value && !/^[A-Za-z0-9_-]{3,100}$/.test(value))
          throw new Error(field);
      }
      const limit = filters.limit ?? 24;
      if (!Number.isInteger(limit) || limit < 1 || limit > 60) {
        throw new Error("catalog_limit_invalid");
      }
      const cursor =
        filters.cursor === undefined
          ? undefined
          : normalizeCatalogCursor(filters.cursor);
      validateCatalogCursor(cursor, "catalog_cursor_invalid");
      params.set("limit", String(limit));
      if (filters.category && filters.category !== "all")
        params.set("category", filters.category);
      if (filters.franchise) params.set("franchise", filters.franchise);
      if (filters.characterId) params.set("character_id", filters.characterId);
      if (filters.attributeId) params.set("attribute_id", filters.attributeId);
      if (filters.folder) params.set("folder", filters.folder);
      if (query) params.set("q", query);
      if (filters.globalSearch) {
        params.set("scope", "all");
      }
      if (cursor) params.set("cursor", cursor);

      const payload = await read(
        "api/catalog/grouped?" + params.toString(),
        signal,
      );
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("invalid_catalog_grouped_page");
      }
      const {
        items,
        nextCursor: rawNextCursor,
        totalGroups,
        totalModels,
      } = payload as {
        items?: unknown;
        nextCursor?: unknown;
        totalGroups?: unknown;
        totalModels?: unknown;
      };
      if (!Array.isArray(items) || items.length > limit) {
        throw new Error("invalid_catalog_grouped_page_items");
      }
      const nextCursor =
        typeof rawNextCursor === "string"
          ? normalizeCatalogCursor(rawNextCursor)
          : rawNextCursor;
      if (
        nextCursor !== null &&
        nextCursor !== undefined &&
        (typeof nextCursor !== "string" ||
          !nextCursor ||
          nextCursor.length > 2048)
      ) {
        throw new Error("invalid_catalog_grouped_page_cursor");
      }
      if (nextCursor && (nextCursor === cursor || items.length === 0)) {
        throw new Error("invalid_catalog_grouped_page_cursor");
      }
      const seen = new Set<string>();
      const groups = items.map((item: unknown) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          throw new Error("invalid_catalog_group");
        }
        const row = item as {
          name?: unknown;
          franchise_slug?: unknown;
          model_count?: unknown;
          image_count?: unknown;
          representative?: unknown;
        };
        const normalizedName = requiredText(row.name, "group_name");
        const franchiseSlug = requiredText(
          row.franchise_slug,
          "group_franchise_slug",
        );
        if (!validCatalogSlug(franchiseSlug)) {
          throw new Error("invalid_catalog_group_franchise");
        }
        const modelCount = wholeNumber(row.model_count, "group_model_count");
        if (modelCount < 1) {
          throw new Error("invalid_catalog_group_model_count");
        }
        const imageCount = wholeNumber(row.image_count, "group_image_count");
        const representative = decodeModel(row.representative);
        // Name normalization is the server's authority (its translate map
        // is not reproducible here); the franchise half of the key is a
        // slug and must match the representative exactly.
        if (representative.franchiseSlug !== franchiseSlug) {
          throw new Error("invalid_catalog_group_representative");
        }
        const identity = normalizedName + "\n" + franchiseSlug;
        if (seen.has(identity)) {
          throw new Error("duplicate_catalog_group");
        }
        seen.add(identity);
        return {
          normalizedName,
          franchiseSlug,
          modelCount,
          imageCount,
          representative,
        };
      });
      return {
        items: groups,
        nextCursor: (nextCursor as string | null | undefined) ?? null,
        totalGroups: wholeNumber(totalGroups, "grouped_total_groups"),
        totalModels: wholeNumber(totalModels, "grouped_total_models"),
      };
    },

    async listCharacterModels(
      filters: PublicCatalogCharacterFilters,
      signal?: AbortSignal,
    ): Promise<PublicCatalogCharacterModelsPage> {
      const name = filters.name ?? "";
      if (!name || Array.from(name).length > 512) {
        throw new Error("catalog_character_name_invalid");
      }
      const franchiseSlug = filters.franchiseSlug ?? "";
      if (!validCatalogSlug(franchiseSlug)) {
        throw new Error("catalog_character_franchise_invalid");
      }
      const limit = filters.limit ?? 24;
      if (!Number.isInteger(limit) || limit < 1 || limit > 60) {
        throw new Error("catalog_limit_invalid");
      }
      const cursor =
        filters.cursor === undefined
          ? undefined
          : normalizeCatalogCursor(filters.cursor);
      validateCatalogCursor(cursor, "catalog_cursor_invalid");
      const params = new URLSearchParams();
      params.set("name", name);
      params.set("franchise", franchiseSlug);
      params.set("limit", String(limit));
      if (cursor) params.set("cursor", cursor);

      const payload = await read(
        "api/catalog/character?" + params.toString(),
        signal,
      );
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("invalid_catalog_character_page");
      }
      const {
        items,
        nextCursor: rawNextCursor,
        totalModels,
      } = payload as {
        items?: unknown;
        nextCursor?: unknown;
        totalModels?: unknown;
      };
      if (!Array.isArray(items) || items.length > limit) {
        throw new Error("invalid_catalog_character_page_items");
      }
      const nextCursor =
        typeof rawNextCursor === "string"
          ? normalizeCatalogCursor(rawNextCursor)
          : rawNextCursor;
      if (
        nextCursor !== null &&
        nextCursor !== undefined &&
        (typeof nextCursor !== "string" ||
          !nextCursor ||
          nextCursor.length > 2048)
      ) {
        throw new Error("invalid_catalog_character_page_cursor");
      }
      if (nextCursor && (nextCursor === cursor || items.length === 0)) {
        throw new Error("invalid_catalog_character_page_cursor");
      }
      const seen = new Set<string>();
      const models = items.map((item: unknown) => {
        const model = decodeModel(item);
        // The name half of the bridge key is normalized on the server;
        // here only the franchise half is checkable, plus id uniqueness.
        if (model.franchiseSlug !== franchiseSlug) {
          throw new Error("invalid_catalog_character_model");
        }
        if (seen.has(model.id)) {
          throw new Error("duplicate_catalog_model_id");
        }
        seen.add(model.id);
        return model;
      });
      return {
        items: models.filter(isPubliclyEligibleCatalogModel),
        nextCursor: (nextCursor as string | null | undefined) ?? null,
        totalModels: wholeNumber(totalModels, "character_total_models"),
      };
    },
  };
}

type SupabaseCatalogRoute = {
  fn: string;
  args: Record<string, unknown>;
  nullIsNotFound?: boolean;
};

/**
 * Maps the gateway's internal `api/...` paths onto the public_catalog_*
 * PostgREST RPC functions created by the 2026-12-13 cutover migration.
 * The RPCs return Worker-identical JSON, including cursor encodings and
 * the `__status` sentinel for folder/page errors the Worker reports as
 * HTTP status codes.
 */
function supabaseCatalogRoute(path: string): SupabaseCatalogRoute {
  const queryIndex = path.indexOf("?");
  const pathname = queryIndex === -1 ? path : path.slice(0, queryIndex);
  const params = new URLSearchParams(
    queryIndex === -1 ? "" : path.slice(queryIndex + 1),
  );
  const segments = pathname.split("/");
  const number = (value: string | null): number | null =>
    value === null ? null : Number(value);
  if (pathname === "api/categories") {
    return { fn: "public_catalog_categories", args: {} };
  }
  if (pathname === "api/franchises") {
    return {
      fn: "public_catalog_franchises",
      args: {
        p_category: params.get("category"),
        p_query: params.get("q"),
        p_limit: number(params.get("limit")),
      },
    };
  }
  if (pathname === "api/folders") {
    return {
      fn: "public_catalog_folders",
      args: {
        p_category: params.get("category"),
        p_franchise: params.get("franchise"),
        p_parent: params.get("parent") ?? "",
      },
    };
  }
  if (pathname === "api/recent") {
    return {
      fn: "public_catalog_recent",
      args: { p_limit: number(params.get("limit")) },
    };
  }
  if (pathname === "api/catalog") {
    return {
      fn: "public_catalog_page",
      args: {
        p_category: params.get("category"),
        p_franchise: params.get("franchise"),
        p_folder: params.get("folder"),
        p_character_id: params.get("character_id"),
        p_attribute_id: params.get("attribute_id"),
        p_query: params.get("q"),
        p_global: params.get("scope") === "all",
        p_limit: number(params.get("limit")),
        p_cursor: params.get("cursor"),
      },
    };
  }
  if (pathname === "api/catalog/grouped") {
    return {
      fn: "public_catalog_grouped_page",
      args: {
        p_category: params.get("category"),
        p_franchise: params.get("franchise"),
        p_folder: params.get("folder"),
        p_character_id: params.get("character_id"),
        p_attribute_id: params.get("attribute_id"),
        p_query: params.get("q"),
        p_global: params.get("scope") === "all",
        p_limit: number(params.get("limit")),
        p_cursor: params.get("cursor"),
      },
    };
  }
  if (pathname === "api/catalog/character") {
    return {
      fn: "public_catalog_character_models",
      args: {
        p_name: params.get("name"),
        p_franchise: params.get("franchise"),
        p_limit: number(params.get("limit")),
        p_cursor: params.get("cursor"),
      },
    };
  }
  if (
    segments.length === 3 &&
    segments[0] === "api" &&
    segments[1] === "models"
  ) {
    return {
      fn: "public_catalog_model",
      args: { p_slug: decodeURIComponent(segments[2]) },
      nullIsNotFound: true,
    };
  }
  if (
    segments.length === 4 &&
    segments[0] === "api" &&
    segments[1] === "models" &&
    segments[3] === "images"
  ) {
    return {
      fn: "public_catalog_gallery",
      args: {
        p_slug: decodeURIComponent(segments[2]),
        p_version: number(params.get("v")),
        p_limit: number(params.get("limit")),
        p_cursor: params.get("cursor"),
      },
      nullIsNotFound: true,
    };
  }
  throw new Error("catalog_route_not_supported");
}

/**
 * Supabase transport for the public catalog (owner decision, 2026-12-13,
 * split by function). Reads go through the public_catalog_* RPC functions
 * with the browser publishable key. Media is NOT served from Supabase:
 * media URLs resolve against the canonical Cloudflare media base (the
 * same base the Worker transport uses), so the `catalog-public` Storage
 * bucket stays empty and image traffic never touches Supabase. Without a
 * valid media base, mediaUrl returns null instead of pointing at an
 * empty bucket.
 */
export function createSupabasePublicCatalogGateway(
  fetcher: typeof fetch,
  config: {
    url: string;
    publishableKey: string;
    mediaBaseUrl?: string;
  } = {
    url: SUPABASE_URL,
    publishableKey: SUPABASE_PUBLISHABLE_KEY,
  },
) {
  const url = config.url?.trim().replace(/\/+$/, "") ?? "";
  const publishableKey = config.publishableKey?.trim() ?? "";
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("catalog_endpoint_not_configured");
  }
  if (
    parsed.protocol !== "https:" ||
    !publishableKey ||
    publishableKey === "local-unconfigured-publishable-key" ||
    publishableKey.startsWith("your-")
  ) {
    throw new Error("catalog_endpoint_not_configured");
  }

  async function read(
    path: string | URL,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const route = supabaseCatalogRoute(String(path));
    const response = await fetcher(`${url}/rest/v1/rpc/${route.fn}`, {
      method: "POST",
      credentials: "omit",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
      },
      body: JSON.stringify(route.args),
      signal,
    });
    if (!response.ok)
      throw new Error(`catalog_request_failed_${response.status}`);
    const payload = (await response.json()) as unknown;
    if (payload === null) {
      if (route.nullIsNotFound) {
        throw new Error("catalog_request_failed_404");
      }
      return payload;
    }
    if (
      typeof payload === "object" &&
      !Array.isArray(payload) &&
      "__status" in payload
    ) {
      throw new Error(
        `catalog_request_failed_${String((payload as { __status: unknown }).__status)}`,
      );
    }
    return payload;
  }

  // Media stays on Cloudflare (split by function, 2026-12-13): resolve
  // media/* keys against the canonical catalog API base, exactly like
  // the Worker transport, so both transports emit identical image URLs.
  // An absent or invalid media base disables media URLs (null) rather
  // than pointing at the never-populated Supabase Storage bucket.
  let mediaBase: URL | null = null;
  try {
    const raw = config.mediaBaseUrl?.trim() ?? "";
    if (raw) {
      const candidate = new URL(raw.endsWith("/") ? raw : `${raw}/`);
      const localDevelopmentProxy =
        import.meta.env.DEV &&
        typeof window !== "undefined" &&
        candidate.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(candidate.hostname) &&
        candidate.pathname === "/catalogo-api/" &&
        candidate.origin === window.location.origin;
      if (
        !candidate.username &&
        !candidate.password &&
        !candidate.search &&
        !candidate.hash &&
        candidate.hostname !== "ordax.com.br" &&
        candidate.hostname !== "www.ordax.com.br" &&
        (candidate.protocol === "https:" || localDevelopmentProxy)
      ) {
        mediaBase = candidate;
      }
    }
  } catch {
    mediaBase = null;
  }

  const mediaUrl = (key: string | null): string | null => {
    const route = encodeCatalogMediaRoute(key);
    if (!route || !mediaBase) return null;
    if (mediaBase.pathname.length + route.length > 4096) return null;
    return new URL(route, mediaBase).toString();
  };
  return buildPublicCatalogGateway(read, mediaUrl);
}
