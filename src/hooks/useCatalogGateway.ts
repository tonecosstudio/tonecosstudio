import { useMemo } from "react";
import { createCanonicalPublicCatalogGateway } from "@/services/catalog/catalog-gateway-provider";

/** Acesso ao catálogo público; `null` quando o ambiente não o configurou. */
export function useCatalogGateway() {
  return useMemo(() => {
    try {
      return createCanonicalPublicCatalogGateway(fetch);
    } catch {
      return null;
    }
  }, []);
}

/** Próxima página, sem repetir cursor: um ciclo no servidor não prende a lista. */
export function nextCatalogCursor(
  last: { nextCursor: string | null },
  _pages: unknown,
  _param: string,
  params: string[],
): string | undefined {
  return last.nextCursor && !params.includes(last.nextCursor)
    ? last.nextCursor
    : undefined;
}
