/**
 * Serviço de Gestão de Estágios de Produção
 *
 * Este serviço gerencia o histórico de estágios, conclusão de estágios,
 * upload de fotos e cálculo de datas estimadas de conclusão.
 */
import { supabase } from "@/integrations/supabase/client";
import type { ProductionStageRecord, StageType } from "./stage-types";

// ============================================================================

type ProductionStageRaw = Record<string, unknown>;

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nullableStringValue(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function numberValue(value: unknown): number {
  return typeof value === "number" ? value : 0;
}

function nullableNumberValue(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function booleanValue(value: unknown): boolean {
  return typeof value === "boolean" ? value : false;
}

function stringArrayValue(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

// ============================================================================
// Função: Buscar Histórico de Estágios
// ============================================================================

/**
 * Busca o histórico completo de estágios de um item de produção
 *
 * @param productionQueueId - ID do item na fila de produção
 * @returns Array de registros de estágios ordenados por stage_order
 */
async function getStageHistory(productionQueueId: string): Promise<ProductionStageRecord[]> {
  const { data, error } = await supabase
    .from("production_stages")
    .select("*")
    .eq("production_queue_id", productionQueueId)
    .order("stage_order", { ascending: true });

  if (error) {
    throw new Error(`Erro ao buscar histórico de estágios: ${error.message}`);
  }

  return (data || []).map((stage) => transformStageRecord(stage as ProductionStageRaw));
}

// ============================================================================
// Função: Completar Estágio
// ============================================================================


// ============================================================================
// Função: Upload de Foto de Estágio
// ============================================================================


// ============================================================================
// Função: Calcular Data Estimada de Conclusão
// ============================================================================

/**
 * Calcula a data estimada de conclusão baseada nos estágios restantes
 *
 * Esta função:
 * 1. Busca todos os estágios do item
 * 2. Identifica estágios pendentes
 * 3. Soma as durações estimadas dos estágios restantes
 * 4. Adiciona à data atual para calcular conclusão estimada
 * 5. Considera apenas dias úteis (segunda a sexta)
 *
 * @param productionQueueId - ID do item na fila de produção
 * @returns Data estimada de conclusão
 */
export async function calculateEstimatedCompletion(productionQueueId: string): Promise<Date> {
  // Buscar todos os estágios
  const stages = await getStageHistory(productionQueueId);

  // Calcular horas restantes
  let remainingHours = 0;

  for (const stage of stages) {
    if (stage.status === "pending") {
      // Estágio ainda não iniciado - usar duração estimada
      remainingHours += stage.estimatedDuration;
    } else if (stage.status === "in_progress") {
      // Estágio em progresso - calcular tempo restante
      if (stage.startedAt) {
        const elapsed = (Date.now() - new Date(stage.startedAt).getTime()) / (1000 * 60 * 60);
        const remaining = Math.max(0, stage.estimatedDuration - elapsed);
        remainingHours += remaining;
      } else {
        remainingHours += stage.estimatedDuration;
      }
    }
    // Estágios completos ou bloqueados não contam
  }

  // Calcular data de conclusão (considerando apenas dias úteis)
  const now = new Date();
  const estimatedDate = new Date(now);
  let hoursToAdd = remainingHours;

  while (hoursToAdd > 0) {
    estimatedDate.setHours(estimatedDate.getHours() + 1);

    // Pular fins de semana (sábado = 6, domingo = 0)
    const dayOfWeek = estimatedDate.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      hoursToAdd -= 1;
    }
  }

  return estimatedDate;
}

// ============================================================================
// Funções Auxiliares
// ============================================================================

/**
 * Transforma dados do banco para o formato da interface ProductionStageRecord
 */
function transformStageRecord(data: ProductionStageRaw): ProductionStageRecord {
  return {
    id: stringValue(data.id),
    productionQueueId: stringValue(data.production_queue_id),
    stageName: stringValue(data.stage_name) as StageType,
    stageOrder: numberValue(data.stage_order),
    status: stringValue(data.status) as ProductionStageRecord["status"],
    startedAt: nullableStringValue(data.started_at),
    completedAt: nullableStringValue(data.completed_at),
    estimatedDuration: numberValue(data.estimated_duration),
    actualDuration: nullableNumberValue(data.actual_duration),
    assignedTo: nullableStringValue(data.assigned_to),
    assignedToName: nullableStringValue(data.assigned_to_name),
    assignedAt: nullableStringValue(data.assigned_at),
    notes: nullableStringValue(data.notes),
    photos: stringArrayValue(data.photos),
    isBlocked: booleanValue(data.is_blocked),
    blockReason: nullableStringValue(data.block_reason),
    blockedAt: nullableStringValue(data.blocked_at),
    unblockedAt: nullableStringValue(data.unblocked_at),
    createdAt: stringValue(data.created_at),
    updatedAt: stringValue(data.updated_at),
  };
}
