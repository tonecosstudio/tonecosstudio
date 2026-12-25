import { createCanonicalPublicCatalogGateway } from "@/services/catalog/catalog-gateway-provider";

/** Como o cliente e o painel leem as peças de um pedido. */

/** Sem nome no catálogo, o endereço da peça vira texto: "hulk-cinza", "Hulk cinza". */
export function nameFromSlug(slug: string): string {
  const words = slug.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Nomes do catálogo público. O que não for encontrado fica de fora do mapa. */
export async function loadPieceNames(
  slugs: readonly string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  let gateway: ReturnType<typeof createCanonicalPublicCatalogGateway> = null;
  try {
    if (slugs.length > 0) gateway = createCanonicalPublicCatalogGateway(fetch);
  } catch {
    return names;
  }
  if (!gateway) return names;
  const catalog = gateway;
  await Promise.all(
    [...new Set(slugs)].map(async (slug) => {
      try {
        const { name } = await catalog.getModel(slug);
        if (name) names.set(slug, name);
      } catch {
        // Fica o nome tirado do endereço.
      }
    }),
  );
  return names;
}

const FINISH: Record<string, string> = {
  pintado: "Pintada à mão",
  painted: "Pintada à mão",
  "sem pintura": "Sem pintura",
  unpainted: "Sem pintura",
};
export const finishText = (finishing: string): string =>
  FINISH[finishing] ?? "A combinar";
