import { beforeEach, describe, expect, it, vi } from "vitest";
import { callAdminRpc } from "@/services/admin/rpc/admin-rpc-gateway";
import { assignProductionRpc } from "../production/admin-production-mutations-service";

// Reescrito na correção do estágio 11 (arbitragem SITE-COVERAGE-ARBITRAGEM):
// o wrapper assignProduction de production-service.ts — que chamava a RPC,
// reidratava a fila e disparava a notificação de atribuição engolindo a
// falha dela — foi apagado na Onda B4 (95d08cc), sem chamador de produção.
// A superfície viva é assignProductionRpc, testada aqui de verdade contra
// o gateway mockado (mapeamento de argumentos e propagação de erro); a
// confirmação do atribuído retornado pela RPC é provada em
// admin-production-mutations-service.test.ts. A garantia da notificação
// de atribuição morreu com o wrapper: nenhum código de produção a envia
// hoje neste caminho (registro da aposentadoria).

vi.mock("@/services/admin/rpc/admin-rpc-gateway", () => ({
  callAdminRpc: vi.fn(),
}));

const callAdminRpcMock = vi.mocked(callAdminRpc);
const queueId = "11111111-1111-4111-8111-111111111111";
const userId = "33333333-3333-4333-8333-333333333333";

describe("Production Assignment Logic", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    callAdminRpcMock.mockResolvedValue({ id: queueId, assigned_to: userId });
  });

  it("assigns production through the centralized admin RPC", async () => {
    await expect(assignProductionRpc({ queueId, userId })).resolves.toBeUndefined();

    expect(callAdminRpcMock).toHaveBeenCalledWith("admin_assign_production", {
      p_queue_id: queueId,
      p_user_id: userId,
      p_reason: null,
    });
  });

  it("passes reassignment reason to the admin RPC", async () => {
    await assignProductionRpc({ queueId, userId, reason: "Balanceamento de carga" });

    expect(callAdminRpcMock).toHaveBeenCalledWith("admin_assign_production", {
      p_queue_id: queueId,
      p_user_id: userId,
      p_reason: "Balanceamento de carga",
    });
  });

  it("throws when assignment RPC fails", async () => {
    callAdminRpcMock.mockRejectedValueOnce(new Error("Update failed"));

    await expect(assignProductionRpc({ queueId, userId })).rejects.toThrow("Update failed");
  });
});
