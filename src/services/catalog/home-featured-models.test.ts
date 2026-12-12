import { describe, expect, it } from "vitest";
import { homeFeaturedModels, orderFeaturedFirst } from "./home-featured-models";

const models = [
  { id: "a", name: "A" },
  { id: "b", name: "B" },
  { id: "c", name: "C" },
];

describe("home featured models", () => {
  it("ships with an empty manifest: no reordering by default", () => {
    expect(homeFeaturedModels).toEqual([]);
    expect(orderFeaturedFirst(models, homeFeaturedModels)).toEqual(models);
  });

  it("moves manifest models first, in manifest order", () => {
    const ordered = orderFeaturedFirst(models, [
      { modelId: "c" },
      { modelId: "a" },
    ]);
    expect(ordered.map((model) => model.id)).toEqual(["c", "a", "b"]);
  });

  it("ignores manifest ids that are not in the gateway window", () => {
    const ordered = orderFeaturedFirst(models, [
      { modelId: "missing" },
      { modelId: "b" },
    ]);
    expect(ordered.map((model) => model.id)).toEqual(["b", "a", "c"]);
  });
});
