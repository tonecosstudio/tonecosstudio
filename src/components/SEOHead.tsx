import { Helmet } from "react-helmet-async";
import { CONTACT } from "@/config/constants";
import { BRAND_NAME } from "@/config/brand";

interface SEOHeadProps {
  title?: string;
  description?: string;
  keywords?: string[];
  image?: string;
  url?: string;
  type?: "website" | "article" | "product";
  noindex?: boolean;
  jsonLd?: Record<string, unknown>;
}

function formatBrandTitle(title?: string): string {
  const normalized = title?.trim();
  if (!normalized) return BRAND_NAME;
  if (
    normalized === BRAND_NAME ||
    normalized.endsWith(` | ${BRAND_NAME}`) ||
    normalized.endsWith(` — ${BRAND_NAME}`)
  ) {
    return normalized;
  }
  return `${normalized} | ${BRAND_NAME}`;
}

export default function SEOHead({
  title,
  description = "TONART Studio — modelos para referência, esculturas sob encomenda e acompanhamento de pedidos.",
  keywords = [
    "estatuetas",
    "colecionáveis",
    "premium",
    "artesanal",
    "tonart",
    "collectibles",
  ],
  image = "/og-image.png",
  url,
  type = "website",
  noindex = false,
  jsonLd,
}: SEOHeadProps) {
  const fullTitle = formatBrandTitle(title);
  const siteUrl = CONTACT.WEBSITE_URL.replace(/\/$/, "");
  // Canonical and social URLs are always built on the canonical site
  // origin (CONTACT.WEBSITE_URL, configured as https://tonartstudio.com.br
  // in production), never on the host that happens to serve the page:
  // preview aliases, *.vercel.app hosts and the catalogo. subdomain must
  // consolidate their signals onto the apex instead of declaring
  // themselves canonical. This requires VITE_WEBSITE_URL to hold the apex
  // origin in the deployment environment; without it WEBSITE_URL falls
  // back to the serving origin and the consolidation does not happen.
  const canonicalUrl = url
    ? url.startsWith("http")
      ? siteUrl + new URL(url).pathname
      : siteUrl + (url.startsWith("/") ? url : `/${url}`)
    : typeof window !== "undefined"
      ? siteUrl + window.location.pathname
      : siteUrl;
  const fullImageUrl = image.startsWith("http")
    ? image
    : `${siteUrl}${image.startsWith("/") ? image : `/${image}`}`;

  return (
    <Helmet>
      <html lang="pt-BR" />
      <title>{fullTitle}</title>
      <meta name="description" content={description.slice(0, 160)} />
      <meta name="keywords" content={keywords.join(", ")} />
      {noindex && <meta name="robots" content="noindex,nofollow" />}

      <link rel="canonical" href={canonicalUrl} />

      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description.slice(0, 160)} />
      <meta property="og:image" content={fullImageUrl} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content={BRAND_NAME} />
      <meta property="og:locale" content="pt_BR" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description.slice(0, 160)} />
      <meta name="twitter:image" content={fullImageUrl} />

      <meta name="language" content="pt-BR" />
      <meta name="theme-color" content="#0a0a0a" />

      {jsonLd && (
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      )}
    </Helmet>
  );
}
