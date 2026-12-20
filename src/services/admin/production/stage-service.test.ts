import { beforeEach, describe, expect, it, vi } from "vitest";
import { calculateEstimatedCompletion } from "./stage-service";
import { supabase } from "@/integrations/supabase/client";

// Reescrito na correção do estágio 11 (arbitragem SITE-COVERAGE-ARBITRAGEM):
// - getStageHistory é privada desde a Onda B4 (95d08cc) e só é consumida
//   por calculateEstimatedCompletion — a busca (tabela, filtro, ordenação)
//   e a propagação do erro dela são provadas aqui através dessa superfície
//   pública. O formato completo do registro transformado não é mais
//   observável por API pública; a transformação segue exercitada pelos
//   campos que o cálculo consome (status, estimatedDuration).
// - APOSENTADOS (Onda B4): os describes de completeStage e uploadStagePhoto
//   cobriam funções apagadas na B4, sem chamador de produção. Completar
//   estágio era updateProductionStage/updateProductionStageRpc —
//   aposentados na Tranche 2 do gateway admin-rpc (patch T2-P5,
//   2026-12-16), junto das RPCs fósseis admin_update_production_stage*;
//   upload de foto de estágio não tem equivalente vivo (o bucket
//   production-photos não é referenciado por nenhum código de produção
//   atual).

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(),
  },
}));

describe("Stage Service", () => {
  const rawStage = {
    id: "stage-1",
    production_queue_id: "queue-1",
    stage_name: "printing",
    stage_order: 5,
    status: "completed",
    started_at: "2026-04-01T10:00:00Z",
    completed_at: "2026-04-03T10:00:00Z",
    estimated_duration: 48,
    actual_duration: 48,
    assigned_to: "user-1",
    assigned_to_name: "Joao Silva",
    assigned_at: "2026-04-01T10:00:00Z",
    notes: "Impressao aprovada",
    photos: ["https://example.com/photo1.jpg"],
    is_blocked: false,
    block_reason: null,
    blocked_at: null,
    unblocked_at: null,
    created_at: "2026-04-01T10:00:00Z",
    updated_at: "2026-04-03T10:00:00Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("calculateEstimatedCompletion", () => {
    it("deve buscar historico de estagios ordenado por stage_order", async () => {
      const order = vi.fn().mockResolvedValue({ data: [rawStage], error: null });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      vi.mocked(supabase.from).mockReturnValue({ select } as never);

      const result = await calculateEstimatedCompletion("queue-1");

      expect(supabase.from).toHaveBeenCalledWith("production_stages");
      expect(select).toHaveBeenCalledWith("*");
      expect(eq).toHaveBeenCalledWith("production_queue_id", "queue-1");
      expect(order).toHaveBeenCalledWith("stage_order", { ascending: true });
      expect(result).toBeInstanceOf(Date);
    });

    it("deve lancar erro se busca falhar", async () => {
      const order = vi.fn().mockResolvedValue({
        data: null,
        error: { message: "Database error" },
      });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      vi.mocked(supabase.from).mockReturnValue({ select } as never);

      await expect(calculateEstimatedCompletion("queue-1")).rejects.toThrow(
        "Erro ao buscar histórico de estágios: Database error",
      );
    });

    it("deve calcular data estimada baseada em estagios pendentes", async () => {
      const order = vi.fn().mockResolvedValue({
        data: [
          { ...rawStage, status: "completed", estimated_duration: 48 },
          {
            ...rawStage,
            id: "stage-2",
            stage_name: "painting",
            status: "pending",
            estimated_duration: 4,
          },
        ],
        error: null,
      });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      vi.mocked(supabase.from).mockReturnValue({ select } as never);

      const result = await calculateEstimatedCompletion("queue-1");

      expect(result).toBeInstanceOf(Date);
      expect(result.getTime()).toBeGreaterThan(Date.now());
    });
  });
});
