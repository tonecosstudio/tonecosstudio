/**
 * FIXTURE SINTÉTICA — representa um bundle construído com a fonte "worker"
 * (VITE_CATALOG_SOURCE ausente ou diferente de "supabase"). NÃO é código de
 * produção: é o conteúdo característico que um build worker-mode serviria,
 * montado a partir das strings reais do transporte Worker e do builder
 * compartilhado em src/services/catalog/public-catalog-gateway.ts:
 * o read via `new URL(path, base)` com GET, os caminhos internos
 * api/categories|api/catalog|api/recent, os erros catalog_request_failed_*
 * e invalid_catalog_*, a origem canônica do Worker (que também aparece em
 * builds supabase, via base admin — por isso ela NÃO serve de marcador).
 *
 * O que um build worker-mode NÃO contém — e é isso que o portão procura:
 * o transporte Supabase inteiro é código morto removido no build
 * (CATALOG_SOURCE dobra pra constante), então somem os nomes das RPCs
 * (a da listagem paginada, a de recentes, a da ficha, a da galeria) e o
 * trecho de URL da PostgREST (o caminho rest/v1/rpc entre barras).
 * (Este cabeçalho evita de propósito os literais exatos dos marcadores
 * proibidos: se eles aparecessem aqui, a fixture reprovaria a si mesma.)
 *
 * Desde a Fase 4B (2026-12-20) o "worker" é a fonte GOVERNANTE e esta
 * fixture é a amostra POSITIVA do portão re-apontado: ela aprova por
 * conter as strings do gateway (os caminhos internos e o erro de
 * requisição) e por NÃO conter o transporte Supabase.
 *
 * Prova esperada: `node catalog-source-gate.mjs bundle fixtures/worker-bundle.fixture.js`
 * deve sair com exit 0.
 */
const CANONICAL_WORKER_ORIGIN = "https://tonecos-catalogo-api.tonecosstudio.workers.dev";
function createPublicCatalogGateway(base, fetcher, credentials) {
  async function read(path, signal) {
    const response = await fetcher(new URL(path, base).toString(), {
      method: "GET",
      credentials,
      headers: { Accept: "application/json" },
      signal,
    });
    if (!response.ok) throw new Error(`catalog_request_failed_${response.status}`);
    return response.json();
  }
  async function listCategories(signal) {
    const result = await read("api/categories", signal);
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("invalid_catalog_categories");
    return result.items;
  }
  async function listPage(params, signal) {
    const query = new URLSearchParams(params).toString();
    return read(query ? `api/catalog?${query}` : "api/catalog", signal);
  }
  async function listRecent(limit, signal) {
    return read(`api/recent?limit=${limit}`, signal);
  }
  async function getModel(slug, signal) {
    return read(`api/models/${encodeURIComponent(slug)}`, signal);
  }
  return { listCategories, listPage, listRecent, getModel, adminBase: CANONICAL_WORKER_ORIGIN };
}
export { createPublicCatalogGateway };
