import { generatePath, matchPath } from "react-router-dom";

/**
 * Endereços da loja, em um lugar só, e o que fazer com os que mudaram.
 */

export const RANK_ROUTES = {
  homeRank: "/",
  homeRankCatalog: "/modelos",
  homeRankCategory: "/universo/:category",
  homeRankFranchise: "/universo/:category/:franchise",
  homeRankCharacter: "/modelos/personagem/:slug",
  homeRankModel: "/modelos/:slug",
  homeRankContact: "/contato",
  homeRankTerms: "/termos",
  homeRankPrivacy: "/privacidade",
  homeRankRecovery: "/recuperar-senha",
  homeRankWishes: "/desejos",
  homeRankQuote: "/solicitar-orcamento",
  homeRankAccess: "/login",
  homeRankAccount: "/minha-conta",
  homeRankAccountSection: "/minha-conta/:secao",
  homeRankOrder: "/minha-conta/pedidos/:pedido",
  // `/admin` continua com as ferramentas que ainda só existem no painel antigo.
  homeRankAdmin: "/painel",
  homeRankAdminSection: "/painel/:secao",
  homeRankAdminOrder: "/painel/pedidos/:pedido",
  homeRankAdminCollection: "/painel/colecoes/:colecao",
  homeRankPieces: "/minhas-pecas",
  homeRankSubscribe: "/assinar",
  homeRankCollections: "/colecoes",
  homeRankCollection: "/colecoes/:slug",
  homeRankHow: "/como-funciona",
} as const;

type RankRoute = keyof typeof RANK_ROUTES;
type RankRoutes = Record<RankRoute, string>;

/**
 * Endereços do período de teste. O banco ainda grava avisos com eles, e já há
 * links enviados: cada um leva à mesma página no endereço atual.
 */
const TRIAL_ROUTES: RankRoutes = {
  homeRank: "/home-rank",
  homeRankCatalog: "/home-rank/catalogo",
  homeRankCategory: "/home-rank/catalogo/universo/:category",
  homeRankFranchise: "/home-rank/catalogo/universo/:category/:franchise",
  homeRankCharacter: "/home-rank/catalogo/personagem/:slug",
  homeRankModel: "/home-rank/catalogo/:slug",
  homeRankContact: "/home-rank/contato",
  homeRankTerms: "/home-rank/termos",
  homeRankPrivacy: "/home-rank/privacidade",
  homeRankRecovery: "/home-rank/recuperar-senha",
  homeRankWishes: "/home-rank/desejos",
  homeRankQuote: "/home-rank/orcamento",
  homeRankAccess: "/home-rank/entrar",
  homeRankAccount: "/home-rank/conta",
  homeRankAccountSection: "/home-rank/conta/:secao",
  homeRankOrder: "/home-rank/conta/pedidos/:pedido",
  homeRankAdmin: "/home-rank/admin",
  homeRankAdminSection: "/home-rank/admin/:secao",
  homeRankAdminOrder: "/home-rank/admin/pedidos/:pedido",
  homeRankAdminCollection: "/home-rank/admin/colecoes/:colecao",
  homeRankPieces: "/home-rank/minhas-pecas",
  homeRankSubscribe: "/home-rank/assinar",
  homeRankCollections: "/home-rank/colecoes",
  homeRankCollection: "/home-rank/colecoes/:slug",
  homeRankHow: "/home-rank/como-funciona",
};

const isRoute = (key: string): key is RankRoute => key in RANK_ROUTES;
/** Do endereço mais específico para o mais aberto. */
const KEYS = Object.keys(RANK_ROUTES)
  .filter(isRoute)
  .sort(
    (a, b) =>
      RANK_ROUTES[a].split(":").length - RANK_ROUTES[b].split(":").length,
  );

function split(address: string): [pathname: string, rest: string] {
  const end = address.search(/[?#]/);
  return end < 0 ? [address, ""] : [address.slice(0, end), address.slice(end)];
}
function find(pathname: string, routes: RankRoutes) {
  for (const key of KEYS) {
    const match = matchPath(routes[key], pathname);
    if (match) return { key, params: match.params };
  }
  return null;
}

/** Existe uma página da loja neste endereço. */
export function isRankPath(pathname: string): boolean {
  return find(pathname, RANK_ROUTES) !== null;
}

type Params = Record<string, string | undefined>;
type Target = string | ((params: Params, search: URLSearchParams) => string);
const withQuery = (
  path: string,
  values: Record<string, string | undefined>,
) => {
  const query = new URLSearchParams(
    Object.entries(values).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  );
  return query.size > 0 ? `${path}?${query}` : path;
};
const account = (section?: string) =>
  section
    ? `${RANK_ROUTES.homeRankAccount}/${section}`
    : RANK_ROUTES.homeRankAccount;
const PROFILE: Record<string, string | undefined> = {
  pedidos: "pedidos",
  producao: "pedidos",
  pagamentos: "pedidos",
  colecao: "estante",
  assinatura: "colecoes",
  assinaturas: "colecoes",
  notificacoes: "avisos",
  "dados-pessoais": "dados",
  endereco: "dados",
  preferencias: "dados",
};
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Páginas do site anterior e para onde cada uma leva. */
export const LEGACY_REDIRECTS: ReadonlyArray<
  readonly [pattern: string, target: Target]
> = [
  ["/landing", RANK_ROUTES.homeRank],
  ["/nova-home", RANK_ROUTES.homeRank],
  ["/nova-home/minha-conta", account()],
  [
    "/catalogo",
    (_, search) =>
      withQuery(RANK_ROUTES.homeRankCatalog, Object.fromEntries(search)),
  ],
  ["/catalogo/*", RANK_ROUTES.homeRankCatalog],
  ["/universo", RANK_ROUTES.homeRankCatalog],
  [
    "/universo/personagem/:slug",
    ({ slug }) =>
      withQuery(RANK_ROUTES.homeRankCatalog, { q: slug?.replace(/-/g, " ") }),
  ],
  [
    "/universo/:category/:franchise/:character",
    ({ category = "", franchise = "" }) =>
      generatePath(RANK_ROUTES.homeRankFranchise, { category, franchise }),
  ],
  ["/sobre", RANK_ROUTES.homeRankHow],
  ["/planos", RANK_ROUTES.homeRankCollections],
  [
    "/colecoes/:slug/assinar",
    ({ slug }) => withQuery(RANK_ROUTES.homeRankSubscribe, { colecao: slug }),
  ],
  [
    "/colecoes/:slug/:character",
    ({ slug = "" }) => generatePath(RANK_ROUTES.homeRankCollection, { slug }),
  ],
  ["/cadastro", RANK_ROUTES.homeRankAccess],
  ["/registrar", RANK_ROUTES.homeRankAccess],
  ["/gestao", RANK_ROUTES.homeRankAccess],
  ["/perfil", account()],
  ["/perfil/suporte", RANK_ROUTES.homeRankContact],
  ["/perfil/:section/*", ({ section = "" }) => account(PROFILE[section])],
  [
    "/meus-orcamentos",
    (_, search) => {
      const quote = search.get("quote") ?? "";
      return UUID.test(quote)
        ? generatePath(RANK_ROUTES.homeRankOrder, { pedido: quote })
        : account("pedidos");
    },
  ],
  [
    "/pedido/:type/:id/progresso",
    ({ id = "" }) =>
      UUID.test(id)
        ? generatePath(RANK_ROUTES.homeRankOrder, { pedido: id })
        : account("pedidos"),
  ],
  ["/moedas", account("coins")],
  ["/wishlist", RANK_ROUTES.homeRankWishes],
  ["/notificacoes", account("avisos")],
  ["/dashboard", account()],
  ["/painel-assinante", account("colecoes")],
  ["/migrar-pedido", RANK_ROUTES.homeRankPieces],
];

/** Destino atual de um endereço antigo, ou `null` se ele não mudou. */
export function legacyTarget(address: string): string | null {
  const [pathname, rest] = split(address);
  const trial = find(pathname, TRIAL_ROUTES);
  if (trial) return generatePath(RANK_ROUTES[trial.key], trial.params) + rest;
  const search = new URLSearchParams(rest.split("#")[0]);
  for (const [pattern, target] of LEGACY_REDIRECTS) {
    const match = matchPath(pattern, pathname);
    if (match)
      return typeof target === "string" ? target : target(match.params, search);
  }
  return null;
}

/**
 * Para onde levar depois do login. Só páginas desta identidade: um endereço de
 * fora, ou o próprio login, cai na conta.
 */
export function afterLogin(value: string | null): string {
  const home = RANK_ROUTES.homeRankAccount;
  if (!value || value.length > 2048 || !/^\/(?![/\\])[^\\\s]*$/.test(value))
    return home;
  // O painel de ferramentas segue em `/admin`, atrás do próprio portão.
  if (/^\/admin(?:[/?]|$)/.test(value)) return value;
  const address = legacyTarget(value) ?? value;
  const found = find(split(address)[0], RANK_ROUTES);
  return !found ||
    found.key === "homeRankAccess" ||
    found.key === "homeRankRecovery"
    ? home
    : address;
}
