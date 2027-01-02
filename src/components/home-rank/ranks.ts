import {
  nextRank,
  pointsForPiece,
  rankForPoints,
  type RankLetter,
  type RankPointsRules,
} from "@/services/collector/rank-points";

/** Apresentação dos ranks: nome, vantagem e foto. As regras ficam em rank-points. */
export type Rank = {
  letter: RankLetter;
  level: string;
  perk: string | null;
  photo: { src: string; alt: string; position: string };
  /** Peça recortada do fundo: altura e deslocamento, em % do card. */
  cutout: { src: string; height: number; shift: number };
};

const cutout = (file: string, height: number, shift = 0) => ({
  src: `/home-rank/corte-${file}.webp`,
  height,
  shift,
});
const photo = (file: string, alt: string, position: string) => ({
  src: `/home-rank/${file}`,
  alt,
  position,
});

/** Decisão do dono, 02/01/2027. O brinde não depende do rank. */
export const GIFT = {
  title: "Seu brinde de colecionador",
  text: "Recebeu 21 peças ou completou uma coleção inteira? Você ganha um brinde da TONART Studio.",
};

export const RANKS: readonly Rank[] = [
  {
    letter: "E",
    level: "Entusiasta",
    perk: null,
    photo: photo(
      "flash.webp",
      "Estatueta do Flash entregue a um cliente",
      "50% 15%",
    ),
    cutout: cutout("flash", 86),
  },
  {
    letter: "D",
    level: "Colecionador",
    perk: null,
    photo: photo(
      "sauron.webp",
      "Estatueta do Sauron entregue a um cliente",
      "50% 60%",
    ),
    cutout: cutout("sauron", 74, -3),
  },
  {
    letter: "C",
    level: "Guardião",
    perk: "Voto nas próximas coleções",
    photo: photo(
      "lotr.webp",
      "Estatuetas de Gimli, Legolas e Gollum entregues a um cliente",
      "30% 60%",
    ),
    cutout: cutout("lotr", 68),
  },
  {
    letter: "B",
    level: "Lenda",
    perk: null,
    photo: photo(
      "mulher-hulk.webp",
      "Estatueta da Mulher-Hulk entregue a um cliente",
      "50% 10%",
    ),
    cutout: cutout("mulher-hulk", 82),
  },
  {
    letter: "A",
    level: "Mestre",
    perk: "Desconto em extras",
    photo: photo(
      "kratos.webp",
      "Estatueta do Kratos entregue a um cliente",
      "70% 0%",
    ),
    cutout: cutout("kratos", 82),
  },
  {
    letter: "S",
    level: "Imortal",
    perk: null,
    photo: photo(
      "hulk.webp",
      "Estatueta gigante do Hulk na loja de um cliente",
      "50% 0%",
    ),
    cutout: cutout("hulk", 84, 2),
  },
];

export const rankInfo = (letter: RankLetter): Rank =>
  RANKS.find((rank) => rank.letter === letter)!;

/** Situação de quem tem `points`: rank atual, próximo e quanto falta. */
export function rankProgress(points: number, rules: RankPointsRules) {
  const letter = rankForPoints(points, rules);
  const next = nextRank(letter);
  if (!next) return { letter, next, missing: 0, ratio: 1 };
  const from = rules.minimum[letter];
  const to = rules.minimum[next];
  return {
    letter,
    next,
    missing: to - points,
    ratio: (points - from) / (to - from),
  };
}

/** Menor quantidade de peças de um mesmo valor que alcança o rank. */
export function piecesForRank(
  letter: RankLetter,
  priceBrl: number,
  rules: RankPointsRules,
): number {
  return Math.max(
    1,
    Math.ceil(rules.minimum[letter] / pointsForPiece(priceBrl, rules)),
  );
}

export const formatPoints = (points: number) => {
  const value = Math.round(points);
  return `${value.toLocaleString("pt-BR")} ${value === 1 ? "ponto" : "pontos"}`;
};

export const pieceLabel = (count: number) =>
  `${count} ${count === 1 ? "peça" : "peças"}`;

export const formatMoney = (value: number) =>
  value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  });
