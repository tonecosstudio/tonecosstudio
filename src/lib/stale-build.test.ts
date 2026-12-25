import { beforeEach, describe, expect, it, vi } from "vitest";

describe("site atualizado com a página aberta", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.resetModules();
  });

  it("recarrega uma vez e não entra em laço", async () => {
    const reload = vi.fn();
    const first = await import("./stale-build");
    expect(first.reloadForNewBuild(reload, 1_000_000)).toBe(true);
    expect(first.isReloadingForNewBuild()).toBe(true);

    vi.resetModules();
    const again = await import("./stale-build");
    expect(again.reloadForNewBuild(reload, 1_005_000)).toBe(false);
    expect(again.isReloadingForNewBuild()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    expect(again.reloadForNewBuild(reload, 1_060_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
