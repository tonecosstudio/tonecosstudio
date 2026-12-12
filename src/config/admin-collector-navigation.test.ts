import { describe, expect, it } from "vitest";

import { adminNavigationConfig } from "./admin-navigation.config";
import { ADMIN_ROUTES } from "./routes";

describe("TONART Telegram collector admin entry", () => {
  it("registers the collector as an admin navigation destination", () => {
    const item = adminNavigationConfig
      .flatMap((section) => section.items)
      .find((entry) => entry.id === "telegram-collector");

    expect(ADMIN_ROUTES.telegramCollector).toBe("/admin/telegram-collector");
    expect(item).toMatchObject({
      label: "Galeria e Coletor",
      path: ADMIN_ROUTES.telegramCollector,
      icon: "Layers",
    });
  });
});
