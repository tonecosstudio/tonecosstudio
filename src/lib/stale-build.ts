/**
 * Site atualizado com a página já aberta: os arquivos da versão antiga somem do
 * servidor, e a próxima tela não carrega. Recarregar resolve, porque o endereço
 * já é o da tela pedida. Uma vez só, para uma falha de verdade não virar laço.
 */
const KEY = "tonart:versao-recarregada";
const WAIT_MS = 30_000;
let reloading = false;

export const isReloadingForNewBuild = () => reloading;

export function reloadForNewBuild(
  reload = () => window.location.reload(),
  now = Date.now(),
): boolean {
  if (reloading) return true;
  try {
    if (now - Number(sessionStorage.getItem(KEY) ?? 0) < WAIT_MS) return false;
    sessionStorage.setItem(KEY, String(now));
  } catch {
    // Sem armazenamento não dá para saber se já recarregou: fica a tela de erro.
    return false;
  }
  reloading = true;
  reload();
  return true;
}

export function watchForNewBuild(): void {
  window.addEventListener("vite:preloadError", () => void reloadForNewBuild());
}
