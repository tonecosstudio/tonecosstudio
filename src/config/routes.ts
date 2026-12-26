import { afterLogin, RANK_ROUTES } from "./rank-routes";

export const PUBLIC_ROUTES = {
  /** Páginas da loja: os endereços vivem em `rank-routes.ts`. */
  ...RANK_ROUTES,
  /** Só na biblioteca de catalogo.tonartstudio.com.br. */
  catalogReview: "/catalogo/em-revisao",
  catalogReviewStudios: "/catalogo/em-revisao/estudios",
  catalogUnidentified: "/catalogo/a-identificar",
  catalogUnidentifiedStudios: "/catalogo/a-identificar/estudios",
} as const;

/** Universo e série têm endereço próprio, que o Google indexa; a busca, não. */
export function homeRankCatalogPath({
  q,
  category,
  franchise,
  tipo,
  ordem,
}: {
  q?: string;
  category?: string;
  franchise?: string;
  /** Formato e ordem são recortes da mesma página, por isso vão na query. */
  tipo?: string;
  ordem?: string;
} = {}): string {
  const base = !category
    ? PUBLIC_ROUTES.homeRankCatalog
    : (franchise
        ? PUBLIC_ROUTES.homeRankFranchise.replace(
            ":franchise",
            encodeURIComponent(franchise),
          )
        : PUBLIC_ROUTES.homeRankCategory
      ).replace(":category", encodeURIComponent(category));
  const query = new URLSearchParams(
    Object.entries({ q, tipo, ordem }).filter(
      (entry): entry is [string, string] => Boolean(entry[1]),
    ),
  ).toString();
  return query ? `${base}?${query}` : base;
}
export const homeRankModelPath = (slug: string) =>
  PUBLIC_ROUTES.homeRankModel.replace(":slug", encodeURIComponent(slug));
export const homeRankOrderPath = (id: string) =>
  PUBLIC_ROUTES.homeRankOrder.replace(":pedido", encodeURIComponent(id));
export const homeRankAdminOrderPath = (id: string) =>
  PUBLIC_ROUTES.homeRankAdminOrder.replace(":pedido", encodeURIComponent(id));
export const homeRankCollectionPath = (slug: string) =>
  PUBLIC_ROUTES.homeRankCollection.replace(":slug", encodeURIComponent(slug));
export const homeRankAdminCustomerPath = (id: string) =>
  PUBLIC_ROUTES.homeRankAdminCustomer.replace(
    ":cliente",
    encodeURIComponent(id),
  );
export const homeRankAdminToolPath = (id: string) =>
  PUBLIC_ROUTES.homeRankAdminTool.replace(
    ":ferramenta",
    encodeURIComponent(id),
  );
export const homeRankAdminCollectionPath = (id: string) =>
  PUBLIC_ROUTES.homeRankAdminCollection.replace(
    ":colecao",
    encodeURIComponent(id),
  );
export const homeRankSubscribePath = (
  slug: string,
  pieces?: number,
  mode?: string,
) =>
  `${PUBLIC_ROUTES.homeRankSubscribe}?${new URLSearchParams({
    colecao: slug,
    ...(pieces ? { plano: String(pieces) } : {}),
    ...(mode ? { pagamento: mode } : {}),
  })}`;
export const homeRankCharacterPath = (slug: string) =>
  PUBLIC_ROUTES.homeRankCharacter.replace(":slug", encodeURIComponent(slug));

export const PUBLIC_CATALOG_LABELS = {
  historical: "Catálogo",
  review: "Catálogo em organização",
} as const;

/**
 * Página a que o cliente volta depois de confirmar o e-mail ou trocar a senha.
 * Um link de e-mail nunca leva à administração nem para fora do site.
 */
export function resolveTonecosCustomerReturnPath(
  value: string | null | undefined,
): string {
  const next = afterLogin(value ?? null);
  return /^\/(?:admin|painel)(?:[/?#]|$)/.test(next)
    ? PUBLIC_ROUTES.homeRankAccount
    : next;
}

export function tonecosLoginReturnPath(
  value: string | null | undefined,
): string {
  const next = resolveTonecosCustomerReturnPath(value);
  return next === PUBLIC_ROUTES.homeRankAccount
    ? PUBLIC_ROUTES.homeRankAccess
    : `${PUBLIC_ROUTES.homeRankAccess}?next=${encodeURIComponent(next)}`;
}

export function tonecosRecoveryPath(
  value: string | null | undefined,
  update = false,
): string {
  const next = resolveTonecosCustomerReturnPath(value);
  const params = new URLSearchParams();
  if (update) params.set("action", "update");
  if (next !== PUBLIC_ROUTES.homeRankAccount) params.set("next", next);
  const query = params.toString();
  return PUBLIC_ROUTES.homeRankRecovery + (query ? "?" + query : "");
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function slugifyPathSegment(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function catalogModelDetailsPath(
  modelId: string,
  slugSource?: string | null,
) {
  const safeId = encodeURIComponent(modelId);
  if (!isUuid(modelId)) {
    return PUBLIC_ROUTES.homeRankModel.replace(":slug", safeId);
  }

  const slug = slugifyPathSegment(slugSource ?? "");
  const routeParam = slug ? `${slug}-${modelId}` : modelId;
  return PUBLIC_ROUTES.homeRankModel.replace(
    ":slug",
    encodeURIComponent(routeParam),
  );
}

function hasControlCharacter(value: string): boolean {
  return Array.from(value).some((char) => {
    const code = char.charCodeAt(0);
    return code <= 31 || code === 127;
  });
}

export function isSafeInAppPath(path: string): boolean {
  return (
    path.length <= 2048 &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !hasControlCharacter(path)
  );
}
