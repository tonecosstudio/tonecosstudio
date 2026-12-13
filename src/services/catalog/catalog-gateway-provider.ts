import {
  CANONICAL_CATALOG_API_BASE,
  CATALOG_SOURCE,
} from "@/config/canonical-catalog-endpoint";
import {
  createPublicCatalogGateway,
  createSupabasePublicCatalogGateway,
  type PublicCatalogGateway,
} from "@/services/catalog/public-catalog-gateway";

/**
 * Single entry point the public pages use to obtain the catalog gateway.
 *
 * CATALOG_SOURCE (VITE_CATALOG_SOURCE) selects the transport:
 * - "supabase": public_catalog_* RPCs + the public `catalog-public`
 *   Storage bucket (owner decision, 2026-12-13);
 * - "worker" (default): the Cloudflare Worker through the canonical
 *   same-origin base — the rollback path, unchanged.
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
    return createSupabasePublicCatalogGateway(fetcher);
  }
  if (!CANONICAL_CATALOG_API_BASE) return null;
  return createPublicCatalogGateway(CANONICAL_CATALOG_API_BASE, fetcher);
}
