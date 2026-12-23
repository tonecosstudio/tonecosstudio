import { generatePath, matchPath } from "react-router-dom";

/**
 * Endereços da nova identidade, em um lugar só.
 *
 * Antes da troca ela vive em `/home-rank`. Com `VITE_TONART_RANK_SITE=true`
 * no build, assume os endereços que o site já usa (`/`, `/modelos`,
 * `/minha-conta`...), para manter os links dos clientes e o que o Google já
 * conhece. Voltar atrás é tirar a variável e publicar de novo.
 */
export const RANK_SITE_LIVE = import.meta.env.VITE_TONART_RANK_SITE === "true";

const PREVIEW = {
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
} as const;

type RankRoute = keyof typeof PREVIEW;
export type RankRoutes = Record<RankRoute, string>;

const LIVE: RankRoutes = {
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
};

export const rankRoutes = (live: boolean): RankRoutes => (live ? LIVE : PREVIEW);
export const RANK_ROUTES = rankRoutes(RANK_SITE_LIVE);

const isRoute = (key: string): key is RankRoute => key in PREVIEW;
/** Do endereço mais específico para o mais aberto. */
const KEYS = Object.keys(PREVIEW)
  .filter(isRoute)
  .sort((a, b) => PREVIEW[a].split(":").length - PREVIEW[b].split(":").length);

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

/** Página da nova identidade neste endereço, sem contar o painel antigo. */
export function isRankPath(pathname: string, live = RANK_SITE_LIVE): boolean {
  return find(pathname, rankRoutes(live)) !== null;
}

/**
 * Endereço gravado antes da troca (avisos do banco, links já enviados) no
 * equivalente em vigor. Devolve `null` se não for da nova identidade.
 */
export function currentRankPath(address: string, live = RANK_SITE_LIVE): string | null {
  const [pathname, rest] = split(address);
  const found = find(pathname, PREVIEW);
  if (found) return generatePath(rankRoutes(live)[found.key], found.params) + rest;
  return isRankPath(pathname, live) ? address : null;
}

type Params = Record<string, string | undefined>;
type Target = string | ((params: Params, search: URLSearchParams) => string);
const withQuery = (path: string, values: Record<string, string | undefined>) => {
  const query = new URLSearchParams(Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1])));
  return query.size > 0 ? `${path}?${query}` : path;
};
const account = (section?: string) => (section ? `${LIVE.homeRankAccount}/${section}` : LIVE.homeRankAccount);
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

/** Páginas do site anterior e para onde cada uma leva depois da troca. */
export const LEGACY_REDIRECTS: ReadonlyArray<readonly [pattern: string, target: Target]> = [
  ["/landing", LIVE.homeRank],
  ["/nova-home", LIVE.homeRank],
  ["/nova-home/minha-conta", account()],
  ["/catalogo", (_, search) => withQuery(LIVE.homeRankCatalog, Object.fromEntries(search))],
  ["/catalogo/*", LIVE.homeRankCatalog],
  ["/universo", LIVE.homeRankCatalog],
  ["/universo/personagem/:slug", ({ slug }) => withQuery(LIVE.homeRankCatalog, { q: slug?.replace(/-/g, " ") })],
  ["/universo/:category/:franchise/:character", ({ category = "", franchise = "" }) => generatePath(LIVE.homeRankFranchise, { category, franchise })],
  ["/sobre", LIVE.homeRankHow],
  ["/planos", LIVE.homeRankCollections],
  ["/colecoes/:slug/assinar", ({ slug }) => withQuery(LIVE.homeRankSubscribe, { colecao: slug })],
  ["/colecoes/:slug/:character", ({ slug = "" }) => generatePath(LIVE.homeRankCollection, { slug })],
  ["/cadastro", LIVE.homeRankAccess],
  ["/registrar", LIVE.homeRankAccess],
  ["/gestao", LIVE.homeRankAccess],
  ["/perfil", account()],
  ["/perfil/suporte", LIVE.homeRankContact],
  ["/perfil/:section/*", ({ section = "" }) => account(PROFILE[section])],
  ["/meus-orcamentos", (_, search) => {
    const quote = search.get("quote") ?? "";
    return UUID.test(quote) ? generatePath(LIVE.homeRankOrder, { pedido: quote }) : account("pedidos");
  }],
  ["/pedido/:type/:id/progresso", ({ id = "" }) => (UUID.test(id) ? generatePath(LIVE.homeRankOrder, { pedido: id }) : account("pedidos"))],
  ["/moedas", account("coins")],
  ["/wishlist", LIVE.homeRankWishes],
  ["/notificacoes", account("avisos")],
  ["/dashboard", account()],
  ["/painel-assinante", account("colecoes")],
  ["/migrar-pedido", LIVE.homeRankPieces],
];

/** Destino de um endereço antigo depois da troca, ou `null`. */
export function legacyTarget(address: string): string | null {
  const [pathname, rest] = split(address);
  if (find(pathname, PREVIEW)) return currentRankPath(address, true);
  const search = new URLSearchParams(rest.split("#")[0]);
  for (const [pattern, target] of LEGACY_REDIRECTS) {
    const match = matchPath(pattern, pathname);
    if (match) return typeof target === "string" ? target : target(match.params, search);
  }
  return null;
}

/**
 * Para onde levar depois do login. Só páginas desta identidade: um endereço de
 * fora, ou o próprio login, cai na conta.
 */
export function afterLogin(value: string | null, live = RANK_SITE_LIVE): string {
  const routes = rankRoutes(live);
  const home = routes.homeRankAccount;
  if (!value || value.length > 2048 || !/^\/(?![/\\])[^\\\s]*$/.test(value)) return home;
  // O painel antigo segue em `/admin`, atrás do próprio portão.
  if (live && /^\/admin(?:[/?]|$)/.test(value)) return value;
  const address = (live ? legacyTarget(value) : null) ?? value;
  const found = find(split(address)[0], routes);
  return !found || found.key === "homeRankAccess" || found.key === "homeRankRecovery" ? home : address;
}
