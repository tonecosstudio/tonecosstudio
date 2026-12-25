/** Modo somente leitura da biblioteca pública (catalogo.tonartstudio.com.br). */
import { isPreviewReadOnly } from "./supabase-environment";

export function isCatalogPublicMvpEnabled(): boolean {
  return import.meta.env.VITE_PUBLIC_CATALOG_MVP === "true";
}
/** Legacy global media hold is retired. Only confirmed SpecialSTL models/paths are quarantined. */
export function isCatalogMediaUnderReview(): boolean {
  return false;
}
export function isCatalogMvpReadOnlyConfigurationSafe(): boolean {
  return !isCatalogPublicMvpEnabled() || isPreviewReadOnly();
}
