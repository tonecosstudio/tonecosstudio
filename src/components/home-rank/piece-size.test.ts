import { beforeEach, describe, expect, it } from "vitest";
import {
  quoteSize,
  rememberedSize,
  rememberSize,
  sizeText,
  validPieceCm,
} from "./piece-size";

describe("tamanho da peça", () => {
  beforeEach(() => sessionStorage.clear());

  it("envia a altura nos detalhes e lê de volta", () => {
    const sent = quoteSize({ value: "altura", cm: "20" }, "Com espada");
    expect(sent.scale).toBe("outro");
    expect(sent.notes).toContain("Com espada");
    expect(sizeText(sent.scale, sent.notes)).toBe("20 cm de altura");
  });

  it("mantém a escala e os detalhes como estão", () => {
    expect(quoteSize({ value: "1/10", cm: "20" }, "oi")).toEqual({
      scale: "1/10",
      notes: "oi",
    });
    expect(sizeText("1/10")).toBe("Escala 1/10");
    expect(sizeText("a definir")).toBe("A combinar");
    expect(sizeText("outro", "bem grande")).toBe("Outro, veja os detalhes");
  });

  it("lembra a escolha e recusa altura fora do limite", () => {
    rememberSize({ value: "altura", cm: "20" });
    expect(rememberedSize()).toEqual({ value: "altura", cm: "20" });
    rememberSize({ value: "altura", cm: "900" });
    expect(rememberedSize().value).toBe("a definir");
    expect(validPieceCm("")).toBeNull();
  });
});
