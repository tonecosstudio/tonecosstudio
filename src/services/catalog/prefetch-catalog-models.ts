import { isCatalogMediaUnderReview } from "@/config/catalog-public-mvp";
import { createCanonicalPublicCatalogGateway } from "./catalog-gateway-provider";
import { preloadCatalogImage } from "./preload-catalog-image";
import {
  thumbCoverKey,
  type PublicCatalogCharacterGroup,
  type PublicCatalogGroupedPage,
} from "./public-catalog-gateway";

/**
 * Early start for the /modelos first page.
 *
 * The grouped showcase read (public_catalog_grouped_page, limit 36)
 * used to start only after the entry, the commercial shell AND the
 * page chunk had downloaded and the page had mounted — the longest
 * serial chain in the catalog. Measured on production (2026-12-22,
 * Slow 4G), /modelos LCP was 17.22s against a 4.5s bar, and the LCP
 * element was a catalog cover at the very end of that chain. The Home
 * read got this treatment on 2026-12-21 (prefetch-landing-recent);
 * /modelos never did.
 *
 * The commercial shell calls startCatalogModelsPrefetch as soon as
 * its chunk evaluates on the /modelos route with no query string —
 * the only entry whose scope this prefetch can stand in for (default
 * scope, first page, no cursor). CatalogModelsArcade consumes it
 * through takeCatalogModelsPrefetch under exactly those conditions
 * and otherwise performs its own read, exactly as before. When the
 * read lands, the header cover and the first grid row start
 * downloading immediately (see preload-catalog-image) instead of
 * waiting for the page to render.
 */

/** Must match the CatalogModelsArcade grid page size (PAGE_SIZE). */
const CATALOG_MODELS_PAGE_LIMIT = 36;
/**
 * A taken prefetch must still be fresh enough to stand in for the
 * query (the grid query staleTime is 60s). Anything older is dropped
 * and the page performs its own read, exactly as before.
 */
const CATALOG_MODELS_PREFETCH_MAX_AGE_MS = 30_000;
/** Grid covers warmed on arrival: the first row (2 columns on mobile). */
const CATALOG_MODELS_PRELOAD_COVER_COUNT = 2;

let slot: {
  promise: Promise<PublicCatalogGroupedPage>;
  startedAt: number;
} | null = null;

/**
 * The exact cover URL the grid card renders for a group — the same
 * resolution CharacterCover performs in CatalogModelsArcade, so the
 * preload warms the file the card will actually request.
 */
function characterCoverUrl(
  group: PublicCatalogCharacterGroup,
  mediaUrl: (key: string | null) => string | null,
): string | null {
  const representative = group.representative;
  return representative.telegramPreview
    ? representative.telegramPreview.cover
      ? "/catalogo-api" + representative.telegramPreview.cover
      : null
    : mediaUrl(thumbCoverKey(representative.coverStorageKey));
}

/**
 * Starts the first-page grouped read once, as early as the caller
 * can. Never throws: an unconfigured gateway or a media hold simply
 * leaves the slot empty and the page keeps its previous behaviour.
 */
export function startCatalogModelsPrefetch(): void {
  if (slot) return;
  if (typeof window === "undefined") return;
  try {
    // Mirror the Home prefetch: while catalog media is under review,
    // do not start a read the shell would not otherwise make this
    // early. The page keeps its own behaviour either way.
    if (isCatalogMediaUnderReview()) return;
    const gateway = createCanonicalPublicCatalogGateway(fetch);
    if (!gateway) return;
    const promise = gateway.listGroupedPage({
      limit: CATALOG_MODELS_PAGE_LIMIT,
    });
    // A prefetch nobody consumes must never surface as an unhandled
    // rejection. A consumer awaiting the same promise still sees the
    // failure and the query keeps its error/retry behaviour.
    void promise.catch(() => undefined);
    // The image half of the critical path: the header background is
    // the first group's canonical cover and the grid opens with the
    // first groups' light covers — warm all of them the moment the
    // data lands, at the exact URLs the page is about to request.
    void promise
      .then((page) => {
        const first = page.items[0];
        if (first) {
          preloadCatalogImage(
            gateway.mediaUrl(first.representative.coverStorageKey),
          );
        }
        for (const group of page.items.slice(
          0,
          CATALOG_MODELS_PRELOAD_COVER_COUNT,
        )) {
          preloadCatalogImage(characterCoverUrl(group, gateway.mediaUrl));
        }
      })
      .catch(() => undefined);
    slot = { promise, startedAt: Date.now() };
  } catch {
    slot = null;
  }
}

/**
 * Hands the in-flight (or just-finished) prefetch to its single
 * consumer and clears the slot, so a later remount, filter change or
 * page turn always performs a real read instead of reusing this
 * promise.
 */
export function takeCatalogModelsPrefetch(): Promise<PublicCatalogGroupedPage> | null {
  const current = slot;
  slot = null;
  if (!current) return null;
  if (Date.now() - current.startedAt > CATALOG_MODELS_PREFETCH_MAX_AGE_MS) {
    return null;
  }
  return current.promise;
}
