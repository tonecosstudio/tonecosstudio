import { PRODUCTION_STAGE_LABELS } from "@/config/production-stages";
import type { ProductionStage } from "@/types/production";
import { EXAMPLE_ACCOUNT_PRODUCTION_STAGES } from "@/services/account/tonart-account-example";

/**
 * Stepper de produção — etapas do pedido em produção, no vocabulário
 * canônico de `src/config/production-stages.ts` (mesmos rótulos do
 * acompanhamento do cliente). Só a posição atual é dado de exemplo:
 * as etapas concluídas são as anteriores à etapa atual.
 */
export function NovaHomeAccountStepper({
  currentStage,
}: {
  currentStage: ProductionStage;
}) {
  const currentIndex = EXAMPLE_ACCOUNT_PRODUCTION_STAGES.indexOf(currentStage);

  return (
    <ol className="mt-4 space-y-0">
      {EXAMPLE_ACCOUNT_PRODUCTION_STAGES.map((stage, index) => {
        const completed = currentIndex >= 0 && index < currentIndex;
        const current = index === currentIndex;
        const isLast = index === EXAMPLE_ACCOUNT_PRODUCTION_STAGES.length - 1;
        return (
          <li key={stage} className="relative flex gap-3 pb-5 last:pb-0">
            {!isLast && (
              <span
                aria-hidden="true"
                className={`absolute left-[15px] top-8 h-[calc(100%-24px)] w-[2px] ${
                  completed ? "bg-[#f5b90d]" : "bg-[#3a2f14]"
                }`}
              />
            )}
            <span
              aria-hidden="true"
              className={`relative z-10 flex h-8 w-8 flex-none items-center justify-center border-2 text-[13px] font-bold ${
                completed
                  ? "border-[#f5b90d] bg-[#f5b90d] text-[#191204]"
                  : current
                    ? "border-[#f5b90d] bg-[#14110a] text-[#ffd94d] shadow-[0_0_12px_rgba(245,185,13,0.45)]"
                    : "border-[#3a2f14] bg-[#14110a] text-[#7d735c]"
              }`}
            >
              {completed ? "✓" : String(index + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0 pt-[3px]">
              <p
                className={`text-[15px] font-bold uppercase tracking-[0.06em] ${
                  completed || current ? "text-[#f7f1de]" : "text-[#7d735c]"
                }`}
              >
                {PRODUCTION_STAGE_LABELS[stage]}
              </p>
              {current && (
                <p className="mt-1 text-[13.5px] font-semibold leading-[1.5] text-[#ffd94d]">
                  Etapa atual — em produção na bancada
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
