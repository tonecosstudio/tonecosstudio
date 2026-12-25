import { describe, expect, it } from "vitest";
import { safePath, when } from "./NoticesPanel";

const now = Date.parse("2026-12-22T12:00:00Z");
const before = (minutes: number) =>
  when(new Date(now - minutes * 60_000).toISOString(), now);

describe("avisos", () => {
  it("diz há quanto tempo", () => {
    expect([0, 40, 60, 300, 60 * 25, 60 * 24 * 3].map(before)).toEqual([
      "agora",
      "há 40 minutos",
      "há 1 hora",
      "há 5 horas",
      "ontem",
      "há 3 dias",
    ]);
    expect(before(60 * 24 * 30)).toMatch(/2026/);
  });
  it("só abre caminho do próprio site", () => {
    expect(safePath("/painel")).toBe("/painel");
    expect(safePath("/home-rank/conta/avisos")).toBe("/minha-conta/avisos");
    for (const url of [
      undefined,
      "",
      "https://x.com",
      "//x.com",
      "/\\x.com",
      "javascript:alert(1)",
    ])
      expect(safePath(url)).toBeNull();
  });
});
