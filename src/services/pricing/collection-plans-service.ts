/**
 * TONART — planos de coleção da vitrine (SSOT).
 *
 * A matriz de pacotes exibida na vitrine (avulso, trimestral, semestral,
 * completa) vive no Supabase `subscription_plans` — a mesma tabela que o
 * admin edita em Admin → Planos (RPC
 * `admin_save_subscription_plan_configuration`) e que a migration SSOT
 * vigente (`20261115120000_tonart_collection_coin_commerce_ssot.sql`)
 * governa por trigger: plan_type avulso/trimestral/semestral/anual =
 * 1/3/6/12 peças, preço único (price_pix = price_full). Editar o preço
 * no admin muda o que o cliente vê — sem commit nem deploy.
 *
 * Ordem de leitura (nunca invertida, mesmo padrão das regras de Coins):
 * o banco primeiro e sempre vence quando o conjunto vendável ativo está
 * completo (avulso + trimestral + semestral). Sem conjunto completo —
 * leitura falhou ou planos ainda inativos (comércio dormente) — vale o
 * manifesto local temporário
 * (`src/services/commercial/tonart-commercial-fallback.json`), que é
 * espelho dos valores decididos, nunca fonte. Linha ativa presente mas
 * fora do contrato do banco falha fechado: o espelho não mascara dado
 * corrompido.
 *
 * O plano "completa" é o `anual` do banco. O trigger vigente impede
 * ativar o anual (a completa não tem caminho de venda — decisão do
 * dono), então o cartão da completa vem do espelho enquanto não houver
 * linha anual ativa legível; se um dia houver, ela governa como as
 * demais.
 *
 * O bônus exibido é derivado da regra de Coins vigente
 * (`coins_plan_bonus_per_piece` via `fetchCoinsRules`: peças × bônus por
 * peça; avulso sem bônus de plano, vale o cashback) — a mesma derivação
 * que o manifesto valida. O crédito efetivo por envio segue as colunas
 * `coin_bonus_per_shipment`/`coin_bonus_cap` do plano no banco.
 */

import { supabase } from "@/integrations/supabase/client";
import { log } from "@/lib/logger";
import { fetchCoinsRules } from "@/services/coins/coins-rules-service";
import { decimalToHundredths } from "@/services/commercial/tonart-commerce-rules";
import {
  getLocalFallbackAkatsukiPlans,
  type AkatsukiPlanId,
  type CommercialRulesSource,
} from "@/services/commercial/tonart-commercial-fallback";

export type { CommercialRulesSource } from "@/services/commercial/tonart-commercial-fallback";

export type CollectionPlanId = AkatsukiPlanId;

export interface CollectionPlan {
  plan: CollectionPlanId;
  pieces: number;
  price: number;
  pricePerPiece: number;
  bonusCoins: number;
}

export interface CollectionPlansResult {
  plans: readonly CollectionPlan[];
  source: CommercialRulesSource;
}

type DbPlanType = "avulso" | "trimestral" | "semestral" | "anual";

const PLAN_ID_BY_TYPE: Record<DbPlanType, CollectionPlanId> = {
  avulso: "avulso",
  trimestral: "trimestral",
  semestral: "semestral",
  anual: "completa",
};

const EXPECTED_PIECES_BY_TYPE: Record<DbPlanType, number> = {
  avulso: 1,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

/** Sem estes três ativos no banco, não há oferta de pacotes coerente. */
const SELLABLE_PLAN_TYPES: readonly DbPlanType[] = [
  "avulso",
  "trimestral",
  "semestral",
];

const ALL_PLAN_TYPES: readonly DbPlanType[] = [
  ...SELLABLE_PLAN_TYPES,
  "anual",
];

const PLAN_ORDER: readonly CollectionPlanId[] = [
  "avulso",
  "trimestral",
  "semestral",
  "completa",
];

interface DbPlanRow {
  plan_type: string | null;
  price_full: number | null;
  price_pix: number | null;
  price: number | null;
  deliveries_total: number | null;
}

let cachedResult: CollectionPlansResult | null = null;
let cacheTimestamp = 0;
const CACHE_DURATION = 5 * 60 * 1000;

function invalidPlan(reason: string): Error {
  return new Error(`Configuração de planos de coleção inválida: ${reason}`);
}

function mirrorPlans(): CollectionPlan[] {
  return getLocalFallbackAkatsukiPlans().map((plan) => ({ ...plan }));
}

function bonusForPieces(pieces: number, planBonusPerPiece: number): number {
  // Avulso não tem bônus de plano — vale o cashback do pedido.
  return pieces === 1 ? 0 : pieces * planBonusPerPiece;
}

/**
 * Valida uma linha ativa contra o contrato que o trigger do banco
 * impõe na escrita (preço único, peças por tipo). Linha fora do
 * contrato é dado corrompido: falha fechado, sem espelho.
 */
function validateDbPlanRow(row: DbPlanRow, planType: DbPlanType): number {
  const price = Number(row.price_full ?? row.price);
  if (!Number.isFinite(price) || price <= 0) {
    throw invalidPlan(`price_full do plano ${planType}`);
  }
  try {
    decimalToHundredths(String(price));
  } catch {
    throw invalidPlan(`price_full do plano ${planType}`);
  }
  if (row.price_pix !== null && row.price_pix !== undefined) {
    if (Number(row.price_pix) !== price) {
      throw invalidPlan(`price_pix do plano ${planType}`);
    }
  }
  if (Number(row.deliveries_total) !== EXPECTED_PIECES_BY_TYPE[planType]) {
    throw invalidPlan(`deliveries_total do plano ${planType}`);
  }
  return price;
}

export async function fetchCollectionPlansWithSource(
  options: { forceRefresh?: boolean } = {},
): Promise<CollectionPlansResult> {
  const now = Date.now();
  if (
    !options.forceRefresh &&
    cachedResult &&
    now - cacheTimestamp < CACHE_DURATION
  ) {
    return cachedResult;
  }

  const resolveFromMirror = (): CollectionPlansResult => {
    const resolved: CollectionPlansResult = {
      plans: mirrorPlans(),
      source: "local-fallback",
    };
    cachedResult = resolved;
    cacheTimestamp = now;
    return resolved;
  };

  let rows: DbPlanRow[] | null = null;
  try {
    const { data, error } = await supabase
      .from("subscription_plans")
      .select("plan_type, price_full, price_pix, price, deliveries_total")
      .eq("is_active", true)
      .in("plan_type", [...ALL_PLAN_TYPES]);

    if (error) {
      log.warn("Planos de coleção do fallback local (leitura do banco falhou)", {
        error: error.message,
      });
    } else {
      rows = (data ?? []) as unknown as DbPlanRow[];
    }
  } catch (readError) {
    log.warn("Planos de coleção do fallback local (leitura do banco falhou)", {
      error: readError instanceof Error ? readError.message : String(readError),
    });
  }

  if (rows === null) {
    return resolveFromMirror();
  }

  const priceByType = new Map<DbPlanType, number>();
  for (const row of rows) {
    const planType = (row.plan_type ?? "").trim().toLowerCase() as DbPlanType;
    if (!ALL_PLAN_TYPES.includes(planType)) {
      continue;
    }
    if (priceByType.has(planType)) {
      throw invalidPlan(`plan_type duplicado ativo: ${planType}`);
    }
    priceByType.set(planType, validateDbPlanRow(row, planType));
  }

  if (SELLABLE_PLAN_TYPES.some((planType) => !priceByType.has(planType))) {
    // Comércio dormente ou conjunto parcial: não há oferta coerente no
    // banco, o espelho governa a vitrine inteira.
    log.warn(
      "Planos de coleção do fallback local (conjunto vendável ativo incompleto no banco)",
    );
    return resolveFromMirror();
  }

  // Sem a regra de bônus vigente não há oferta coerente para compor —
  // fetchCoinsRules falha fechado em valor corrompido, e o erro propaga.
  const { planBonusPerPiece } = await fetchCoinsRules();

  const mirrorByPlan = new Map(
    mirrorPlans().map((plan) => [plan.plan, plan] as const),
  );
  const plans = PLAN_ORDER.map((planId) => {
    const planType = (
      Object.keys(PLAN_ID_BY_TYPE) as DbPlanType[]
    ).find((type) => PLAN_ID_BY_TYPE[type] === planId)!;
    const dbPrice = priceByType.get(planType);
    if (dbPrice === undefined) {
      // Completa sem linha anual ativa: cartão do espelho (sem caminho
      // de venda por decisão do dono).
      return mirrorByPlan.get(planId)!;
    }
    const pieces = EXPECTED_PIECES_BY_TYPE[planType];
    return {
      plan: planId,
      pieces,
      price: dbPrice,
      pricePerPiece: dbPrice / pieces,
      bonusCoins: bonusForPieces(pieces, planBonusPerPiece),
    };
  });

  const resolved: CollectionPlansResult = { plans, source: "supabase" };
  cachedResult = resolved;
  cacheTimestamp = now;
  return resolved;
}

/** Planos sem a fonte — para leitores que só precisam dos valores. */
export async function fetchCollectionPlans(
  options: { forceRefresh?: boolean } = {},
): Promise<readonly CollectionPlan[]> {
  return (await fetchCollectionPlansWithSource(options)).plans;
}

export function clearCollectionPlansCache() {
  cachedResult = null;
  cacheTimestamp = 0;
}
