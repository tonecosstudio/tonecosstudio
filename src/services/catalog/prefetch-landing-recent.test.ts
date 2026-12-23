import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicCatalogModel } from "./public-catalog-gateway";

const mocks = vi.hoisted(() => ({
  mediaUnderReview: false,
  gateway: null as null | {
    listRecent: ReturnType<typeof vi.fn>;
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
  return import("./prefetch-landing-recent");
}

function fakeModel(id: string, coverKey?: string): PublicCatalogModel {
  return {
    id,
    coverStorageKey: coverKey ?? `media/${id}/card.webp`,
  } as unknown as PublicCatalogModel;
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

describe("landing recent prefetch", () => {
  it("starts the bounded recent read once and hands it to a single consumer", async () => {
    const models = [fakeModel("mdl_1")];
    const listRecent = vi.fn(async () => models);
    mocks.gateway = { listRecent, mediaUrl };
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    startLandingRecentPrefetch();
    startLandingRecentPrefetch();
    expect(listRecent).toHaveBeenCalledTimes(1);
    expect(listRecent).toHaveBeenCalledWith(24);

    await expect(takeLandingRecentPrefetch()).resolves.toBe(models);
    expect(takeLandingRecentPrefetch()).toBeNull();
  });

  it("stays inert when no gateway is configured", async () => {
    mocks.gateway = null;
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    expect(() => startLandingRecentPrefetch()).not.toThrow();
    expect(takeLandingRecentPrefetch()).toBeNull();
  });

  it("stays inert when the gateway factory throws", async () => {
    mocks.factoryError = true;
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    expect(() => startLandingRecentPrefetch()).not.toThrow();
    expect(takeLandingRecentPrefetch()).toBeNull();
  });

  it("does not read while catalog media is under review", async () => {
    mocks.mediaUnderReview = true;
    const listRecent = vi.fn(async () => []);
    mocks.gateway = { listRecent, mediaUrl };
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    startLandingRecentPrefetch();
    expect(listRecent).not.toHaveBeenCalled();
    expect(takeLandingRecentPrefetch()).toBeNull();
  });

  it("drops a prefetch that is too old to stand in for the query", async () => {
    const listRecent = vi.fn(async () => [fakeModel("mdl_old")]);
    mocks.gateway = { listRecent, mediaUrl };
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    startLandingRecentPrefetch();
    now.mockReturnValue(1_000_000 + 30_001);
    expect(takeLandingRecentPrefetch()).toBeNull();
  });

  it("propagates a rejected read to the consumer without throwing at start", async () => {
    const failure = new Error("catalog_request_failed_500");
    const listRecent = vi.fn(async () => {
      throw failure;
    });
    mocks.gateway = { listRecent, mediaUrl };
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    expect(() => startLandingRecentPrefetch()).not.toThrow();
    await expect(takeLandingRecentPrefetch()).rejects.toBe(failure);
    expect(takeLandingRecentPrefetch()).toBeNull();
  });

  it("preloads the first showcase covers when the read lands", async () => {
    const models = [
      fakeModel("mdl_1"),
      fakeModel("mdl_2"),
      fakeModel("mdl_3"),
      fakeModel("mdl_4"),
    ];
    const listRecent = vi.fn(async () => models);
    mocks.gateway = { listRecent, mediaUrl };
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    startLandingRecentPrefetch();
    await takeLandingRecentPrefetch();
    await new Promise((resolve) => setTimeout(resolve, 0));

    // First row only (3 covers): the fourth model is not warmed.
    expect(preloadedHrefs()).toEqual([
      "https://media.test/media/mdl_1/card.webp",
      "https://media.test/media/mdl_2/card.webp",
      "https://media.test/media/mdl_3/card.webp",
    ]);
  });

  it("never preloads an editorially excluded cover", async () => {
    const models = [
      fakeModel("mdl_20fd1bcacf1504630f1d"), // Malevola — Home exclusion
      fakeModel("mdl_5"),
      fakeModel("mdl_6"),
      fakeModel("mdl_7"),
    ];
    const listRecent = vi.fn(async () => models);
    mocks.gateway = { listRecent, mediaUrl };
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    startLandingRecentPrefetch();
    await takeLandingRecentPrefetch();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(preloadedHrefs()).toEqual([
      "https://media.test/media/mdl_5/card.webp",
      "https://media.test/media/mdl_6/card.webp",
      "https://media.test/media/mdl_7/card.webp",
    ]);
  });
});
