import {
  CANONICAL_CATALOG_API_BASE,
  CATALOG_SOURCE,
} from "@/config/canonical-catalog-endpoint";
import {
  PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  PUBLIC_SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "@/config/supabase-environment";
import {
  createPublicCatalogGateway,
  createSupabasePublicCatalogGateway,
  type PublicCatalogGateway,
} from "@/services/catalog/public-catalog-gateway";

/**
 * Single entry point the public pages use to obtain the catalog gateway.
 *
 * CATALOG_SOURCE (VITE_CATALOG_SOURCE) selects the data transport:
 * - "supabase": public_catalog_* RPCs for catalog data (owner decision,
 *   2026-12-13); media still resolves against the canonical Cloudflare
 *   base below — Supabase serves no catalog images;
 * - "worker" (default): the Cloudflare Worker through the canonical
 *   same-origin base — the rollback path, unchanged.
 *
 * The Supabase transport reads the CONFIGURED project pair
 * (PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_PUBLISHABLE_KEY), never the
 * local-preview-guarded SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY: on a
 * local runtime the guarded pair resolves to the loopback placeholder,
 * the gateway factory rejects the placeholder key, and every catalog
 * page stayed empty. The public RPCs serve only published rows and the
 * publishable key is designed to ship in browsers, so the configured
 * pair is the right source here. The ?? fallback only covers test
 * doubles of the environment module that predate the public pair.
 *
 * Returns null when the selected transport is not configured, exactly
 * like the pages behaved before with an empty canonical base. Throws
 * from the underlying factory are the caller's responsibility, as before.
 * CATALOG_SOURCE is read defensively: test doubles of the endpoint
 * module may not export it, and an unknown value keeps the Worker path.
 */
export function createCanonicalPublicCatalogGateway(
  fetcher: typeof fetch,
): PublicCatalogGateway | null {
  if (CATALOG_SOURCE === "supabase") {
    return createSupabasePublicCatalogGateway(fetcher, {
      url: PUBLIC_SUPABASE_URL ?? SUPABASE_URL,
      publishableKey:
        PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? SUPABASE_PUBLISHABLE_KEY,
      mediaBaseUrl: CANONICAL_CATALOG_API_BASE,
    });
  }
  if (!CANONICAL_CATALOG_API_BASE) return null;
  return createPublicCatalogGateway(CANONICAL_CATALOG_API_BASE, fetcher);
}
