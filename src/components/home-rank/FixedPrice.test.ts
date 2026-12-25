import { describe, expect, it } from "vitest";
import type { Collection } from "@/services/collections/collection-calendar";
import { fixedOffer } from "./FixedPrice";

const make = (data: Partial<Collection>) =>
  ({
    state: "open",
    prices: null,
    items: [{ modelSlug: "itachi" }],
    ...data,
  }) as Collection;
const general = [
  { pieces: 1, price: 300 },
  { pieces: 3, price: 750 },
];

describe("preço fixo da avulsa", () => {
  it("usa a tabela geral ou o preço da coleção", () => {
    expect(fixedOffer("itachi", [make({})], general)?.price).toBe(300);
    expect(
      fixedOffer("itachi", [make({ prices: { "1": 350 } })], general)?.price,
    ).toBe(350);
  });
  it("não inventa preço", () => {
    expect(fixedOffer("bane", [make({})], general)).toBeNull();
    expect(fixedOffer("itachi", [make({ state: "soon" })], general)).toBeNull();
    expect(
      fixedOffer("itachi", [make({ prices: { "3": 750 } })], general),
    ).toBeNull();
  });
});
