import { describe, expect, it, vi } from "vitest";
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
} from "../notification-preferences-service";

// Correção do estágio 11: a asserção de shouldSendNotification neste
// fixture foi APOSENTADA junto com a função (removida do serviço; a
// RPC should_send_notification segue no contrato do banco, sem
// chamador no cliente). O restante do fixture (fetch/update em
// memória, sem tocar o Supabase) segue vivo.
import { DEFAULT_NOTIFICATION_PREFERENCES } from "@/types/notification-preferences";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: mocks.rpc, from: mocks.from },
}));
vi.mock("@/config/supabase-environment", () => ({
  LOCAL_SUPABASE_FALLBACK: true,
}));

describe("local notification preference fixture", () => {
  it("keeps preference edits in memory and does not access Supabase", async () => {
    await expect(fetchNotificationPreferences()).resolves.toEqual(
      DEFAULT_NOTIFICATION_PREFERENCES,
    );

    await updateNotificationPreferences({ item_shipped: false });

    await expect(fetchNotificationPreferences()).resolves.toEqual({
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      item_shipped: false,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
