import {
  thumbCoverKey,
  type PublicCatalogModel,
} from "./public-catalog-gateway";

type MediaUrl = (key: string | null) => string | null;

/**
 * Miniatura que os cards pedem. O preload de `/modelos` usa a mesma regra: se
 * as duas divergirem, o navegador baixa um arquivo que a página não mostra.
 */
export function cardCoverUrl(
  model: Pick<PublicCatalogModel, "coverStorageKey" | "telegramPreview">,
  mediaUrl: MediaUrl,
): string | null {
  if (model.telegramPreview)
    return model.telegramPreview.cover
      ? "/catalogo-api" + model.telegramPreview.cover
      : null;
  return mediaUrl(thumbCoverKey(model.coverStorageKey));
}
