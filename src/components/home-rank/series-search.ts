import { catalogTagKey } from "@/components/catalog/CatalogTaxonomy";

/** Outras formas de chamar a mesma série, sem acento e em minúsculas. */
const SAME_SERIES = [
  ["os cavaleiros do zodiaco", "saint seiya", "knights of the zodiac", "cdz"],
  ["demon slayer", "kimetsu no yaiba"],
  ["attack on titan", "shingeki no kyojin", "ataque dos titas"],
  ["my hero academia", "boku no hero"],
  ["o senhor dos aneis", "lord of the rings"],
  ["tartarugas ninja", "ninja turtles", "tmnt"],
  ["mestres do universo", "he-man", "he man"],
  ["star wars", "guerra nas estrelas"],
  ["world of warcraft", "wow"],
  ["dragon ball", "dragonball", "dbz"],
  ["one piece", "onepiece"],
  ["caca-fantasmas", "caca fantasmas", "ghostbusters"],
  ["exterminador do futuro", "terminator"],
  ["game of thrones", "guerra dos tronos"],
];

/** A série é achada pelo nome que aparece na lista ou por um apelido dela. */
export function seriesMatches(label: string, typed: string): boolean {
  const key = catalogTagKey(typed);
  const name = catalogTagKey(label);
  if (name.includes(key)) return true;
  // Com uma ou duas letras o apelido só traria séries sem relação.
  if (key.length < 3) return false;
  return SAME_SERIES.some(
    (names) =>
      names.some((other) => other.startsWith(key)) &&
      names.some((other) => name.includes(other)),
  );
}
