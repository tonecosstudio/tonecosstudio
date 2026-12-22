import test from "node:test";
import assert from "node:assert/strict";
import {
  FRANCHISE_SLUG_ALIASES,
  FRANCHISE_SLUG_ALIAS_PAIRS,
  canonicalFranchiseSlug,
} from "./franchise-slug-aliases.mjs";

// Censo de slugs de franquia duplicados de 22/12/2026 (classes A+B):
// 52 grupos, 53 perdedores. Este e o contrato que a ingestao tem que
// honrar pra nao ressuscitar slug perdedor ja fundido no banco.
const CENSO_2026_12_22 = [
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

test("mapa cobre os 53 pares do censo de slugs duplicados", () => {
  assert.equal(CENSO_2026_12_22.length, 53);
  for (const [alias, target] of CENSO_2026_12_22) {
    assert.equal(
      FRANCHISE_SLUG_ALIASES.get(alias),
      target,
      `${alias} -> ${target}`,
    );
  }
});

test("pares legados da leva de anime continuam valendo", () => {
  assert.equal(FRANCHISE_SLUG_ALIASES.get("komi-san"), "komi-cant-communicate");
  assert.equal(
    FRANCHISE_SLUG_ALIASES.get("slime"),
    "that-time-i-got-reincarnated-as-a-slime",
  );
  assert.equal(FRANCHISE_SLUG_ALIASES.get("trigun-vash"), "trigun");
});

test("o par furado hells-paradise -> hell-paradise nao existe mais", () => {
  // hell-paradise nao existe na base; o canonico medido e hell-s-paradise.
  assert.equal(FRANCHISE_SLUG_ALIASES.get("hells-paradise"), "hell-s-paradise");
  assert.ok(![...FRANCHISE_SLUG_ALIASES.values()].includes("hell-paradise"));
});

test("mapa nao tem cadeias, auto-apontamentos nem chaves duplicadas", () => {
  assert.equal(FRANCHISE_SLUG_ALIAS_PAIRS.length, FRANCHISE_SLUG_ALIASES.size);
  for (const [alias, target] of FRANCHISE_SLUG_ALIAS_PAIRS) {
    assert.notEqual(alias, target, `${alias} aponta pra si mesmo`);
    assert.ok(
      !FRANCHISE_SLUG_ALIASES.has(target),
      `alvo ${target} nao pode ser chave de outro par (cadeia)`,
    );
    assert.match(alias, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.match(target, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  }
});

test("canonicalFranchiseSlug resolve o perdedor e e idempotente no canonico", () => {
  assert.equal(canonicalFranchiseSlug("hells-paradise"), "hell-s-paradise");
  assert.equal(canonicalFranchiseSlug("boku-no-hero"), "my-hero-academia");
  assert.equal(canonicalFranchiseSlug("james-bond"), "007");
  for (const [, target] of FRANCHISE_SLUG_ALIAS_PAIRS) {
    assert.equal(canonicalFranchiseSlug(target), target);
  }
  assert.equal(canonicalFranchiseSlug("one-piece"), "one-piece");
});
