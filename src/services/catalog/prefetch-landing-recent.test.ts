import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicCatalogModel } from "./public-catalog-gateway";

const mocks = vi.hoisted(() => ({
  mediaUnderReview: false,
  gateway: null as null | {
    listRecent: ReturnType<typeof vi.fn>;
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

function fakeModel(id: string): PublicCatalogModel {
  return { id } as unknown as PublicCatalogModel;
}

afterEach(() => {
  mocks.mediaUnderReview = false;
  mocks.gateway = null;
  mocks.factoryError = false;
  vi.restoreAllMocks();
});

describe("landing recent prefetch", () => {
  it("starts the bounded recent read once and hands it to a single consumer", async () => {
    const models = [fakeModel("mdl_1")];
    const listRecent = vi.fn(async () => models);
    mocks.gateway = { listRecent };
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
    mocks.gateway = { listRecent };
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    startLandingRecentPrefetch();
    expect(listRecent).not.toHaveBeenCalled();
    expect(takeLandingRecentPrefetch()).toBeNull();
  });

  it("drops a prefetch that is too old to stand in for the query", async () => {
    const listRecent = vi.fn(async () => [fakeModel("mdl_old")]);
    mocks.gateway = { listRecent };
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
    mocks.gateway = { listRecent };
    const { startLandingRecentPrefetch, takeLandingRecentPrefetch } =
      await loadModule();

    expect(() => startLandingRecentPrefetch()).not.toThrow();
    await expect(takeLandingRecentPrefetch()).rejects.toBe(failure);
    expect(takeLandingRecentPrefetch()).toBeNull();
  });
});
