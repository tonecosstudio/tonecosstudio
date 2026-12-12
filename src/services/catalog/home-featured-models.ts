/**
 * Curadoria da vitrine da Home — manifesto de modelos em destaque.
 *
 * Segue o padrão do manifesto de renders aprovados
 * (public-render-approvals.json): a curadoria é dado, não copy da Home.
 * Os IDs são os IDs canônicos do catálogo (gateway). Um ID que não existe
 * no retorno do gateway é ignorado; zero registros = nenhuma reordenação
 * (a ordem do gateway não muda). Preço nunca vive aqui: é dado comercial
 * e só aparece no orçamento.
 */
import manifest from "./home-featured-models.json";

export type HomeFeaturedModel = {
  modelId: string;
};

export const homeFeaturedModels: readonly HomeFeaturedModel[] = (
  manifest as { featured: HomeFeaturedModel[] }
).featured;

/** Modelos do manifesto primeiro, na ordem dele; o restante mantém a ordem. */
export function orderFeaturedFirst<T extends { id: string }>(
  models: readonly T[],
  featured: readonly HomeFeaturedModel[] = homeFeaturedModels,
): T[] {
  const order = new Map(featured.map((entry, index) => [entry.modelId, index]));
  const featuredModels = [...models]
    .filter((model) => order.has(model.id))
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const rest = models.filter((model) => !order.has(model.id));
  return [...featuredModels, ...rest];
}
