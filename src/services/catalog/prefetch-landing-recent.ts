import { isCatalogMediaUnderReview } from "@/config/catalog-public-mvp";
import { createCanonicalPublicCatalogGateway } from "./catalog-gateway-provider";
import { preloadCatalogImage } from "./preload-catalog-image";
import type { PublicCatalogModel } from "./public-catalog-gateway";

/**
 * Early start for the Home showcase read.
 *
 * The LandingPage showcase fetches one bounded recent-models window
 * (limit 24) through the canonical public catalog gateway. Measured on
 * production (2026-12-21, Slow 4G), that read only started after two lazy
 * chunk hops — entry → commercial shell → LandingPage — leaving the RPC
 * at ~8s and the first cover (the home LCP) past 10s. The commercial
 * shell calls startLandingRecentPrefetch as soon as its chunk evaluates
 * on the home route, so the identical read is already in flight while the
 * page chunk loads; LandingPage consumes it through
 * takeLandingRecentPrefetch and otherwise falls back to its own fetch.
 * Same gateway, same limit, same decoders — only the start time moves.
 */

/** Must match the LandingPage showcase query (limit 24). */
const LANDING_RECENT_LIMIT = 24;
/**
 * Editorial exclusions apply only to Home, never to the catalog or
 * media. They live here — not in the page — because the critical-path
 * preload below must pick exactly the covers the showcase will render
 * first, and the page imports the same set for its own filter.
 */
export const HOME_EXCLUDED_MODEL_IDS = new Set([
  "mdl_20fd1bcacf1504630f1d", // Malevola
  "mdl_93be42fe77b0641688f3", // Morrigan
  "mdl_f49a9e4caa5e19646979", // Lilith
]);
/**
 * Covers warmed as soon as the read lands: the first showcase row —
 * 2 cards on mobile, 3 from the sm breakpoint up. The first of them is
 * the measured home LCP; warming the row also feeds the M3 count.
 */
const LANDING_PRELOAD_COVER_COUNT = 3;
/**
 * A taken prefetch must still be fresh enough to stand in for the query
 * (the showcase query staleTime is 60s). Anything older is dropped and
 * the page performs its own read, exactly as before this module existed.
 */
const LANDING_RECENT_PREFETCH_MAX_AGE_MS = 30_000;

let slot: {
  promise: Promise<PublicCatalogModel[]>;
  startedAt: number;
} | null = null;

/**
 * Starts the showcase read once, as early as the caller can. Never
 * throws: an unconfigured gateway or a media hold simply leaves the slot
 * empty and the page keeps its previous behaviour.
 */
export function startLandingRecentPrefetch({
  covers = LANDING_PRELOAD_COVER_COUNT,
}: {
  /** Covers above the fold. The new home opens with its own art, so it warms none. */
  covers?: number;
} = {}): void {
  if (slot) return;
  if (typeof window === "undefined") return;
  try {
    // While catalog media is under review the Home makes no recent read
    // at all; do not fire one here either.
    if (isCatalogMediaUnderReview()) return;
    const gateway = createCanonicalPublicCatalogGateway(fetch);
    if (!gateway) return;
    const promise = gateway.listRecent(LANDING_RECENT_LIMIT);
    // A prefetch nobody consumes must never surface as an unhandled
    // rejection. A consumer awaiting the same promise still sees the
    // failure and the query keeps its error/retry behaviour.
    void promise.catch(() => undefined);
    // The image half of the critical path: the moment the data lands,
    // start the first showcase covers downloading. They are the LCP
    // candidates, and waiting for the page chunk to render before the
    // browser even asks for them was the serial hop the 2026-12-22
    // re-measurement still caught. Same filter and order the page
    // applies, so the warmed URLs are the ones the cards request.
    void promise
      .then((models) => {
        const firstCovers = models
          .filter((model) => !HOME_EXCLUDED_MODEL_IDS.has(model.id))
          .slice(0, covers);
        for (const model of firstCovers) {
          preloadCatalogImage(gateway.mediaUrl(model.coverStorageKey));
        }
      })
      .catch(() => undefined);
    slot = { promise, startedAt: Date.now() };
  } catch {
    slot = null;
  }
}

/**
 * Hands the in-flight (or just-finished) prefetch to its single consumer
 * and clears the slot, so a later remount or refetch always performs a
 * real read instead of reusing this promise.
 */
export function takeLandingRecentPrefetch(): Promise<
  PublicCatalogModel[]
> | null {
  const current = slot;
  slot = null;
  if (!current) return null;
  if (Date.now() - current.startedAt > LANDING_RECENT_PREFETCH_MAX_AGE_MS) {
    return null;
  }
  return current.promise;
}
