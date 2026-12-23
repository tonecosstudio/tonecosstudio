import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  PublicCatalogCharacterGroup,
  PublicCatalogGroupedPage,
} from "./public-catalog-gateway";

const mocks = vi.hoisted(() => ({
  mediaUnderReview: false,
  gateway: null as null | {
    listGroupedPage: ReturnType<typeof vi.fn>;
    mediaUrl: (key: string | null) => string | null;
  },
  factoryError: false,
}));

vi.mock("@/config/catalog-public-mvp", () => ({
  isCatalogMediaUnderReview: () => mocks.mediaUnderReview,
}));

vi.mock("./catalog-gateway-provider", () => ({
  createCanonicalPublicCatalogGateway: () => {
    if (mocks.factoryError) throw new Error("catalog_endpoint_not_configured");
    return mocks.gateway;
  },
}));

async function loadModule() {
  vi.resetModules();
  return import("./prefetch-catalog-models");
}

function fakeGroup(coverKey: string): PublicCatalogCharacterGroup {
  return {
    representative: { id: "mdl_" + coverKey, coverStorageKey: coverKey },
  } as unknown as PublicCatalogCharacterGroup;
}

function fakePage(groups: PublicCatalogCharacterGroup[]): PublicCatalogGroupedPage {
  return {
    items: groups,
    nextCursor: null,
    totalGroups: groups.length,
    totalModels: groups.length,
  };
}

function mediaUrl(key: string | null): string | null {
  return key ? "https://media.test/" + key : null;
}

function preloadedHrefs(): (string | null)[] {
  return Array.from(
    document.head.querySelectorAll('link[rel="preload"][as="image"]'),
  ).map((link) => link.getAttribute("href"));
}

afterEach(() => {
  mocks.mediaUnderReview = false;
  mocks.gateway = null;
  mocks.factoryError = false;
  document.head.innerHTML = "";
  vi.restoreAllMocks();
});

describe("catalog models prefetch", () => {
  it("starts the bounded grouped read once and hands it to a single consumer", async () => {
    const page = fakePage([fakeGroup("media/a/card.webp")]);
    const listGroupedPage = vi.fn(async () => page);
    mocks.gateway = { listGroupedPage, mediaUrl };
    const { startCatalogModelsPrefetch, takeCatalogModelsPrefetch } =
      await loadModule();

    startCatalogModelsPrefetch();
    startCatalogModelsPrefetch();
    expect(listGroupedPage).toHaveBeenCalledTimes(1);
    expect(listGroupedPage).toHaveBeenCalledWith({ limit: 36 });

    await expect(takeCatalogModelsPrefetch()).resolves.toBe(page);
    expect(takeCatalogModelsPrefetch()).toBeNull();
  });

  it("stays inert when no gateway is configured", async () => {
    mocks.gateway = null;
    const { startCatalogModelsPrefetch, takeCatalogModelsPrefetch } =
      await loadModule();

    expect(() => startCatalogModelsPrefetch()).not.toThrow();
    expect(takeCatalogModelsPrefetch()).toBeNull();
  });

  it("stays inert when the gateway factory throws", async () => {
    mocks.factoryError = true;
    const { startCatalogModelsPrefetch, takeCatalogModelsPrefetch } =
      await loadModule();

    expect(() => startCatalogModelsPrefetch()).not.toThrow();
    expect(takeCatalogModelsPrefetch()).toBeNull();
  });

  it("does not read while catalog media is under review", async () => {
    mocks.mediaUnderReview = true;
    const listGroupedPage = vi.fn(async () => fakePage([]));
    mocks.gateway = { listGroupedPage, mediaUrl };
    const { startCatalogModelsPrefetch, takeCatalogModelsPrefetch } =
      await loadModule();

    startCatalogModelsPrefetch();
    expect(listGroupedPage).not.toHaveBeenCalled();
    expect(takeCatalogModelsPrefetch()).toBeNull();
  });

  it("drops a prefetch that is too old to stand in for the query", async () => {
    const listGroupedPage = vi.fn(async () =>
      fakePage([fakeGroup("media/old/card.webp")]),
    );
    mocks.gateway = { listGroupedPage, mediaUrl };
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    const { startCatalogModelsPrefetch, takeCatalogModelsPrefetch } =
      await loadModule();

    startCatalogModelsPrefetch();
    now.mockReturnValue(1_000_000 + 30_001);
    expect(takeCatalogModelsPrefetch()).toBeNull();
  });

  it("propagates a rejected read to the consumer without throwing at start", async () => {
    const failure = new Error("catalog_request_failed_500");
    const listGroupedPage = vi.fn(async () => {
      throw failure;
    });
    mocks.gateway = { listGroupedPage, mediaUrl };
    const { startCatalogModelsPrefetch, takeCatalogModelsPrefetch } =
      await loadModule();

    expect(() => startCatalogModelsPrefetch()).not.toThrow();
    await expect(takeCatalogModelsPrefetch()).rejects.toBe(failure);
    expect(takeCatalogModelsPrefetch()).toBeNull();
  });

  it("preloads the header cover and the first grid row when the read lands", async () => {
    const page = fakePage([
      fakeGroup("media/a/card.webp"),
      fakeGroup("media/b/card.webp"),
      fakeGroup("media/c/card.webp"),
    ]);
    const listGroupedPage = vi.fn(async () => page);
    mocks.gateway = { listGroupedPage, mediaUrl };
    const { startCatalogModelsPrefetch, takeCatalogModelsPrefetch } =
      await loadModule();

    startCatalogModelsPrefetch();
    await takeCatalogModelsPrefetch();
    await new Promise((resolve) => setTimeout(resolve, 0));

    // Header background: the first group's canonical (card) cover.
    // Grid row: the first two groups' light (thumb) covers — the third
    // group is not warmed.
    expect(preloadedHrefs()).toEqual([
      "https://media.test/media/a/card.webp",
      "https://media.test/media/a/thumb.webp",
      "https://media.test/media/b/thumb.webp",
    ]);
  });
});
