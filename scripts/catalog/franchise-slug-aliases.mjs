// Mapa de aliases de slug de franquia (perdedor -> canonico) usado pelas
// cargas do catalogo. Sem ele, uma carga nova pode ressuscitar um slug
// perdedor ja fundido no banco.
//
// Fontes:
// - pares legados que ja viviam em apply-anime-webp-taxonomy-wave.mjs;
// - censo de slugs de franquia duplicados de 22/12/2026 (classes A+B:
//   52 grupos, 53 perdedores — duplicata mecanica e titulo localizado x
//   titulo original da mesma obra).
//
// Regras do mapa:
// - toda chave e um slug perdedor/duplicado; todo alvo e o slug canonico;
// - nenhum alvo pode ser chave de outro par (sem cadeias);
// - nenhum par aponta pra si mesmo;
// - o alvo tem que existir na base: o par legado
//   hells-paradise -> hell-paradise apontava pra um slug inexistente e foi
//   corrigido pra hell-s-paradise pelo censo.

export const FRANCHISE_SLUG_ALIAS_PAIRS = [
  // Pares legados (ja existiam na leva de anime).
  ["komi-san", "komi-cant-communicate"],
  ["slime", "that-time-i-got-reincarnated-as-a-slime"],
  ["trigun-vash", "trigun"],
  // Censo 22/12/2026 — Classe A: duplicata mecanica (grafia, sufixo
  // -franquia, artigo, nome curto x completo).
  ["hells-paradise", "hell-s-paradise"],
  ["ranma-12", "ranma-1-2"],
  ["soul-calibur", "soulcalibur"],
  ["warhammer-40000", "warhammer-40-000"],
  ["afro-samurai-franquia", "afro-samurai"],
  ["bob-esponja-franquia", "bob-esponja"],
  ["donkey-kong-franquia", "donkey-kong"],
  ["harry-potter-franquia", "harry-potter"],
  ["indiana-jones-franquia", "indiana-jones"],
  ["john-wick-franquia", "john-wick"],
  ["popeye-franquia", "popeye"],
  ["rambo-franquia", "rambo"],
  ["robocop-franquia", "robocop"],
  ["cavaleiros-do-zodiaco", "os-cavaleiros-do-zodiaco"],
  ["as-tartarugas-ninja", "tartarugas-ninja"],
  ["zelda", "the-legend-of-zelda"],
  ["halloween", "halloween-a-noite-do-terror"],
  ["changeman", "esquadrao-relampago-changeman"],
  ["frieren", "frieren-e-a-jornada-para-o-alem"],
  ["frieren-beyond-journey-s-end", "frieren-e-a-jornada-para-o-alem"],
  ["he-man-franquia", "mestres-do-universo"],
  ["samurai-x", "rurouni-kenshin"],
  // Censo 22/12/2026 — Classe B: titulo localizado x titulo original.
  ["boku-no-hero", "my-hero-academia"],
  ["warcraft", "world-of-warcraft"],
  ["dune", "duna"],
  ["gargoyles", "gargulas"],
  ["pacific-rim", "circulo-de-fogo"],
  ["underworld", "anjos-da-noite"],
  ["a-viagem-de-chihiro", "spirited-away"],
  ["howl-s-moving-castle", "o-castelo-animado"],
  ["pirates-of-the-caribbean", "piratas-do-caribe"],
  ["xena-warrior-princess", "xena-a-princesa-guerreira"],
  ["a-nightmare-on-elm-street", "a-hora-do-pesadelo"],
  ["the-conjuring", "invocacao-do-mal"],
  ["the-fly", "a-mosca"],
  ["scream", "panico"],
  ["atlantis-the-lost-empire", "atlantis-o-reino-perdido"],
  ["the-incredibles", "os-incriveis"],
  ["the-road-to-el-dorado", "o-caminho-para-el-dorado"],
  ["the-x-files", "arquivo-x"],
  ["men-in-black", "mib-homens-de-preto"],
  ["starship-troopers", "tropas-estelares"],
  ["the-fifth-element", "o-quinto-elemento"],
  ["the-mummy", "a-mumia"],
  ["rick-e-morty", "rick-and-morty"],
  ["avatar-last-airbender", "avatar-a-lenda-de-aang"],
  ["os-flintstones", "the-flintstones"],
  ["she-ra-a-princesa-do-poder", "she-ra-princess-of-power"],
  ["tom-and-jerry", "tom-e-jerry"],
  ["pinky-and-the-brain", "pinky-e-o-cerebro"],
  ["baywatch", "s-o-s-malibu"],
  ["james-bond", "007"],
  ["metal-gear", "metal-gear-solid"],
];

export const FRANCHISE_SLUG_ALIASES = new Map(FRANCHISE_SLUG_ALIAS_PAIRS);

export function canonicalFranchiseSlug(slug) {
  return FRANCHISE_SLUG_ALIASES.get(slug) || slug;
}
