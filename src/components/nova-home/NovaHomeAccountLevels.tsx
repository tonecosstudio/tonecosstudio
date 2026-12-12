import type {
  CoinsRules,
  CommercialRulesSource,
} from "@/services/coins/coins-rules-service";
import { NovaHomeLevels } from "./NovaHomeLevels";

/**
 * Níveis da Minha Conta: os 6 níveis de colecionador, com o nível atual
 * em destaque, mais os níveis exclusivos da coleção Akatsuki — separados
 * do nível geral, como na decisão do dono. Na conta real sem peças
 * recebidas confirmadas, o nível fica "a confirmar"; a coleção Akatsuki
 * fica "a confirmar" sem coleção configurada no admin.
 */
export function NovaHomeAccountLevels({
  rules,
  source,
  piecesReceived,
  akatsukiOwned,
}: {
  rules?: CoinsRules;
  source?: CommercialRulesSource;
  piecesReceived: number | null;
  akatsukiOwned: number | null;
}) {
  return (
    <div>
      {piecesReceived === null && (
        <p className="mb-6 border-2 border-[#f5b90d] bg-[rgba(245,185,13,0.08)] px-4 py-3 text-[14.5px] font-bold leading-[1.55] text-[#ffd94d]">
          Nível a confirmar — as peças recebidas ainda não foram confirmadas
          nesta conta.
        </p>
      )}
      <NovaHomeLevels
        rules={rules}
        source={source}
        activePieces={piecesReceived ?? 0}
      />

      <div className="mt-10">
        <h3
          className="text-[clamp(15px,2.2vw,21px)] uppercase leading-[1.6] text-[#f7f1de]"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          Níveis da coleção Akatsuki
        </h3>
        <p className="mb-6 mt-2 text-[16px] leading-[1.55] text-[#b3a888]">
          Cada coleção tem emblema, ranking e nível próprios, separados do nível
          geral. O emblema é status — não muda Coins nem desconto.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <article
            className={`border-2 px-5 py-5 ${
              (akatsukiOwned ?? 0) >= 6
                ? "border-[#f5b90d] bg-[#1a160d] shadow-[0_0_0_2px_#000,0_0_18px_rgba(245,185,13,0.35)]"
                : "border-[#3a2f14] bg-[#14110a]"
            }`}
          >
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#ff8a1e]">
              Nível exclusivo
            </span>
            <h4 className="mt-2 text-[18px] font-semibold uppercase leading-[1.3] text-[#f7f1de]">
              Guardião da Akatsuki
            </h4>
            <span className="mt-1 block text-[12px] font-bold uppercase tracking-[0.08em] text-[#ffd94d]">
              6 peças da coleção
            </span>
            <p className="mt-2 text-[14.5px] leading-[1.45] text-[#b3a888]">
              {akatsukiOwned === null
                ? "Quantidade a confirmar."
                : akatsukiOwned >= 6
                  ? "Alcançado — você tem 6 peças da Akatsuki ou mais."
                  : `Você tem ${akatsukiOwned} de 6 peças — faltam ${6 - akatsukiOwned}.`}
            </p>
          </article>
          <article
            className={`border-2 px-5 py-5 ${
              (akatsukiOwned ?? 0) >= 12
                ? "border-[#f5b90d] bg-[#1a160d] shadow-[0_0_0_2px_#000,0_0_18px_rgba(245,185,13,0.35)]"
                : "border-[#3a2f14] bg-[#14110a]"
            }`}
          >
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#ff8a1e]">
              Nível exclusivo
            </span>
            <h4 className="mt-2 text-[18px] font-semibold uppercase leading-[1.3] text-[#f7f1de]">
              Mestre da Akatsuki
            </h4>
            <span className="mt-1 block text-[12px] font-bold uppercase tracking-[0.08em] text-[#ffd94d]">
              12 peças da coleção
            </span>
            <p className="mt-2 text-[14.5px] leading-[1.45] text-[#b3a888]">
              {akatsukiOwned === null
                ? "Quantidade a confirmar."
                : akatsukiOwned >= 12
                  ? "Alcançado — coleção completa."
                  : `Você tem ${akatsukiOwned} de 12 peças — faltam ${12 - akatsukiOwned}.`}
            </p>
          </article>
        </div>
      </div>
    </div>
  );
}
