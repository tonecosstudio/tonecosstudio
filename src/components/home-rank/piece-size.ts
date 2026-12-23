/** Tamanhos oferecidos no orçamento e a escolha feita na página da peça. */
export const SCALES = [
  { value: "a definir", label: "Quero ajuda para escolher" },
  { value: "1/10", label: "1/10, cerca de 21 cm", height: 21 },
  { value: "1/6", label: "1/6, cerca de 36 cm", height: 36 },
  { value: "outro", label: "Outra, conto nos detalhes" },
] as const;
export type ScaleValue = (typeof SCALES)[number]["value"];

const KEY = "tonart:tamanho";

export function rememberScale(value: ScaleValue) {
  try {
    sessionStorage.setItem(KEY, value);
  } catch {
    // Sem armazenamento, o cliente escolhe de novo no pedido.
  }
}
export function rememberedScale(): ScaleValue {
  try {
    const saved = sessionStorage.getItem(KEY);
    return SCALES.find((item) => item.value === saved)?.value ?? "a definir";
  } catch {
    return "a definir";
  }
}
