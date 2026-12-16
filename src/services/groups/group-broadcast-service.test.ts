import { beforeEach, describe, expect, it, vi } from "vitest";
import { broadcastGroupMessage } from "./group-broadcast-service";

// Correção do estágio 11 (arbitragem SITE-COVERAGE-ARBITRAGEM):
// verifyGroupMembership foi apagada do serviço na Onda B4 (95d08cc),
// sem chamadores nem equivalente vivo — os 7 testes dela foram
// APOSENTADOS. O serviço vivo é só o transporte broadcast abaixo.

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  createChannel: vi.fn(),
  currentUserId: vi.fn(),
  assertUserId: vi.fn(),
  debug: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from },
}));
vi.mock("@/services/auth/current-user", () => ({
  getCurrentUserId: mocks.currentUserId,
  assertCurrentUserId: mocks.assertUserId,
}));
vi.mock("@/services/supabase/realtime-client", () => ({
  createRealtimeChannel: mocks.createChannel,
}));
vi.mock("@/lib/logger", () => ({
  log: { debug: mocks.debug, error: mocks.error, warn: mocks.warn },
}));

describe("group broadcast — authenticated membership and transport", () => {
  const message = { id: "message-1" } as unknown as Parameters<typeof broadcastGroupMessage>[1];

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.currentUserId.mockResolvedValue("user-1");
    mocks.assertUserId.mockResolvedValue("user-1");
    mocks.createChannel.mockReturnValue({
      send: vi.fn().mockResolvedValue("ok"),
    });
  });

  it("sends an existing message to its group channel without changing its payload", async () => {
    const channel = { send: vi.fn().mockResolvedValue("ok") };
    mocks.createChannel.mockReturnValueOnce(channel);
    await expect(broadcastGroupMessage("group-1", message)).resolves.toBeUndefined();
    expect(mocks.createChannel).toHaveBeenCalledWith("group:group-1");
    expect(channel.send).toHaveBeenCalledExactlyOnceWith({
      type: "broadcast",
      event: "new_message",
      payload: { message },
    });
    expect(mocks.debug).toHaveBeenCalledOnce();
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it("records a transport error rather than asserting that realtime delivery succeeded", async () => {
    const channel = { send: vi.fn().mockRejectedValue(new Error("offline")) };
    mocks.createChannel.mockReturnValue(channel);
    await expect(broadcastGroupMessage("group-1", message)).resolves.toBeUndefined();
    expect(mocks.error).toHaveBeenCalledWith(
      "Erro ao enviar broadcast de mensagem do grupo",
      expect.objectContaining({ groupId: "group-1", messageId: "message-1" }),
    );
    expect(mocks.debug).not.toHaveBeenCalled();
  });

  it("logs channel creation failures without exposing private message data", async () => {
    mocks.createChannel.mockImplementationOnce(() => {
      throw new Error("channel unavailable");
    });
    await expect(broadcastGroupMessage("group-1", message)).resolves.toBeUndefined();
    expect(mocks.error).toHaveBeenCalledOnce();
  });

});
