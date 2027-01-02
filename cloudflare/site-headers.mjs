/**
 * Cabeçalhos do site na Cloudflare, lidos de `vercel.json`: uma lista só vale
 * para as duas hospedagens. O build grava `_headers` para os arquivos, e o
 * Worker aplica os mesmos nas respostas que ele monta.
 */
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Entende o que `vercel.json` usa: `(.*)`, `:path*` e `:nome`. */
const toRegExp = (source) =>
  new RegExp(
    `^${source
      .split(/(\(\.\*\)|:[a-z]+\*|:[a-z]+)/)
      .map((part) => (part === "(.*)" || /^:[a-z]+\*$/.test(part) ? ".*" : /^:[a-z]+$/.test(part) ? "[^/]+" : escape(part)))
      .join("")}$`,
  );

export function headersFor(rules, path) {
  return rules
    .filter((rule) => toRegExp(rule.source).test(path))
    .flatMap((rule) => rule.headers.map(({ key, value }) => [key, value]));
}

/** Formato de arquivo da Cloudflare: `*` no fim e `:nome` no meio. */
export function headersFile(rules) {
  return rules
    .map((rule) => {
      const source = rule.source.replace("(.*)", "*").replace(":path*", "*");
      return [source, ...rule.headers.map(({ key, value }) => `  ${key}: ${value}`)].join("\n");
    })
    .join("\n\n")
    .concat("\n");
}
