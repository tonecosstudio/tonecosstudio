/** Personagem adulto de referência. A escala mede só ele, em pé e sem base. */
const CHARACTER_CM = 180;
const standing = (ratio: number) => Math.round(CHARACTER_CM / ratio);

export const formatCm = (cm: number) => `${cm.toLocaleString("pt-BR")} cm`;

/**
 * Tamanhos oferecidos no orçamento. Nas escalas, `height` é o personagem em pé;
 * em "altura", o cliente pede a estatueta inteira em centímetros, com base.
 */
export const SIZES = [
  { value: "a definir", label: "Quero ajuda para escolher" },
  {
    value: "1/10",
    label: `Escala 1/10, personagem em pé com ${standing(10)} cm`,
    height: standing(10),
  },
  {
    value: "1/6",
    label: `Escala 1/6, personagem em pé com ${standing(6)} cm`,
    height: standing(6),
  },
  { value: "altura", label: "Por altura, em centímetros" },
  { value: "outro", label: "Outro, conto nos detalhes" },
] as const;
export type SizeValue = (typeof SIZES)[number]["value"];
export type SizeChoice = { value: SizeValue; cm: string };

/**
 * Alturas que o pedido aceita, em centímetros inteiros. A loja não tem altura
 * mínima: o orçamento diz o que dá para fazer.
 */
export const PIECE_CM = { min: 1, max: 120 };
export function validPieceCm(cm: string): number | null {
  const height = Number(cm);
  return Number.isInteger(height) &&
    height >= PIECE_CM.min &&
    height <= PIECE_CM.max
    ? height
    : null;
}

const HEIGHT_NOTE = "Altura desejada da estatueta: ";

/**
 * O pedido guarda só as escalas conhecidas. A altura vai como "outro", com o
 * valor na primeira linha dos detalhes, e `sizeText` a lê de volta.
 */
export function quoteSize(choice: SizeChoice, notes: string) {
  if (choice.value !== "altura") return { scale: choice.value, notes };
  return {
    scale: "outro" as const,
    notes: `${HEIGHT_NOTE}${choice.cm} cm\n${notes}`.trim(),
  };
}

/** Tamanho de um pedido, como aparece na conta e no painel. */
export function sizeText(scale: string, notes?: string | null): string {
  if (scale === "a definir") return "A combinar";
  if (scale !== "outro") return `Escala ${scale}`;
  const line = notes?.split("\n", 1)[0] ?? "";
  return line.startsWith(HEIGHT_NOTE)
    ? `${line.slice(HEIGHT_NOTE.length)} de altura`
    : "Outro, veja os detalhes";
}

/** Tamanho escolhido, para a mensagem de quem pede sem conta. */
export function choiceText({ value, cm }: SizeChoice): string {
  if (value === "altura") return `${cm} cm de altura`;
  return value === "1/10" || value === "1/6" ? `escala ${value}` : "";
}

const KEY = "tonart:tamanho";

export function rememberSize({ value, cm }: SizeChoice) {
  try {
    sessionStorage.setItem(KEY, `${value}|${cm}`);
  } catch {
    // Sem armazenamento, o cliente escolhe de novo no pedido.
  }
}
export function rememberedSize(): SizeChoice {
  try {
    const [saved, cm = ""] = (sessionStorage.getItem(KEY) ?? "").split("|");
    const value = SIZES.find((item) => item.value === saved)?.value;
    if (value && (value !== "altura" || validPieceCm(cm))) return { value, cm };
  } catch {
    // Sem armazenamento, começa do padrão.
  }
  return { value: "a definir", cm: "" };
}
