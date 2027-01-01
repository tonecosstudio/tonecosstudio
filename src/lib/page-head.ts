/**
 * O HTML já chega com título, descrição e foto para o Google e para o link
 * compartilhado. Ao abrir, cada página põe os dela: a marca do Helmet faz os
 * novos tomarem o lugar dos antigos, em vez de saírem em dobro. `robots` fica de
 * fora: o bloqueio antes do lançamento não pode sumir quando a página abre.
 */
export function handOverHead(head: HTMLHeadElement = document.head): void {
  const tags =
    'meta[name="description"], meta[name="keywords"], meta[name="theme-color"], meta[name^="twitter:"], meta[property^="og:"], link[rel="canonical"]';
  for (const tag of head.querySelectorAll(tags))
    tag.setAttribute("data-rh", "true");
}
