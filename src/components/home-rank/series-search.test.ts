import { describe, expect, it } from "vitest";
import { seriesMatches } from "@/components/home-rank/series-search";

describe("busca de séries", () => {
  it("acha pelo nome da lista, com ou sem acento", () => {
    expect(seriesMatches("O Senhor dos Anéis", "aneis")).toBe(true);
  });
  it("acha pelo apelido, mesmo digitado pela metade", () => {
    expect(seriesMatches("Os Cavaleiros do Zodíaco", "Saint Sei")).toBe(true);
    expect(seriesMatches("Tartarugas Ninja", "tmnt")).toBe(true);
  });
  it("não traz séries sem relação", () => {
    expect(seriesMatches("Marvel", "saint seiya")).toBe(false);
    expect(seriesMatches("World of Warcraft", "cd")).toBe(false);
  });
});
