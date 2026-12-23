/**
 * Early start for one catalog cover image.
 *
 * A cover URL only becomes known when the catalog read resolves, which
 * is still one React render before the page's <img> can ask for it.
 * Measured on production (2026-12-22, Slow 4G), that last serial hop —
 * data → render → image — kept a catalog card image as the LCP of both
 * the Home and /modelos even after the chunk and data chains were
 * parallelised. Injecting a high-priority preload the moment the data
 * lands lets the image download overlap the render instead of waiting
 * for it; when the <img> mounts with the same URL the browser already
 * has the file (or has it in flight at the same priority).
 *
 * One preload per URL per page load: repeats are dropped, and a link
 * already present in the document (e.g. injected by an earlier
 * prefetch) is left alone.
 */
const injectedUrls = new Set<string>();

export function preloadCatalogImage(url: string | null | undefined): void {
  if (!url) return;
  if (typeof document === "undefined") return;
  if (injectedUrls.has(url)) return;
  const existing = document.head.querySelectorAll(
    'link[rel="preload"][as="image"]',
  );
  for (const link of existing) {
    if (link.getAttribute("href") === url) {
      injectedUrls.add(url);
      return;
    }
  }
  const link = document.createElement("link");
  // Attributes, not properties: the `as` property does not reflect to
  // the attribute in every DOM implementation, and the scan above (and
  // any later dedupe) reads attributes.
  link.setAttribute("rel", "preload");
  link.setAttribute("as", "image");
  link.setAttribute("href", url);
  link.setAttribute("fetchpriority", "high");
  document.head.appendChild(link);
  injectedUrls.add(url);
}
