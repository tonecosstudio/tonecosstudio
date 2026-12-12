import {
  levelForPiecesReceived,
  type CoinsRules,
  type CommercialRulesSource,
} from "@/services/coins/coins-rules-service";
import { FallbackNotice } from "@/components/arcade/FallbackNotice";

/** Benefícios extras por nível — só os que existem na decisão do dono. */
const LEVEL_EXTRA: Partial<Record<string, string>> = {
  GUARDIÃO: "Voto nas próximas coleções.",
  MESTRE: "Desconto em extras e frete grátis.",
  IMORTAL: "Brinde exclusivo do nível.",
};

const LEVELS = [
  { minPieces: 1, name: "Entusiasta", need: "1 peça" },
  { minPieces: 3, name: "Colecionador", need: "3 peças" },
  { minPieces: 6, name: "Guardião", need: "6 peças" },
  { minPieces: 12, name: "Lenda", need: "12 peças" },
  { minPieces: 24, name: "Mestre", need: "24 peças" },
  { minPieces: 36, name: "Imortal", need: "36 peças" },
] as const;

const BAR_COLORS = [
  "#8a6a10",
  "#b8890a",
  "#d9a50c",
  "#f5b90d",
  "#ffd94d",
  "#fff0b3",
];

/**
 * Níveis de colecionador — barra de XP do concept, dentro da seção de
 * Coins. Suas peças recebidas viram XP: quanto maior a coleção, maior
 * o cashback e os privilégios. Cada coleção ainda tem emblema e ranking
 * próprios. O nível ativo é o do simulador (peças já recebidas).
 * Cashback por pedido, toda vez: 5% no início, 7% a partir de 3 peças
 * recebidas, 8% a partir de 12. Peças antigas contam para colocar o
 * cliente no nível, sem gerar Coins nem brinde retroativo.
 */
export function NovaHomeLevels({
  rules,
  source,
  activePieces = 0,
}: {
  rules?: CoinsRules;
  source?: CommercialRulesSource;
  activePieces?: number;
}) {
  const activeIndex = LEVELS.reduce(
    (found, level, index) => (activePieces >= level.minPieces ? index : found),
    -1,
  );

  return (
    <div className="mt-14">
      <h3
        className="text-[clamp(15px,2.2vw,21px)] uppercase leading-[1.6] text-[#f7f1de]"
        style={{ fontFamily: "'Press Start 2P', monospace" }}
      >
        Níveis de colecionador
      </h3>
      <p className="mb-6 mt-2 text-[16px] leading-[1.55] text-[#b3a888]">
        Suas peças recebidas viram XP: quanto maior a coleção, maior o cashback
        e os privilégios. Cada coleção ainda tem emblema e ranking próprios.
      </p>
      {!rules ? (
        <p className="text-[15px] leading-[1.55] text-[#b3a888]">
          Níveis em atualização — valores confirmados no orçamento.
        </p>
      ) : (
        <>
          <div className="nova-levels-grid grid gap-2">
            {LEVELS.map((level, index) => {
              const resolved = levelForPiecesReceived(level.minPieces, rules);
              const extra = LEVEL_EXTRA[level.name.toUpperCase()];
              const active = index === activeIndex;
              return (
                <div
                  key={level.name}
                  className={`border-2 bg-[#14110a] px-3 py-4 transition-[border-color,box-shadow] duration-200 ${
                    active
                      ? "border-[#f5b90d] bg-[#1a160d] shadow-[0_0_0_2px_#000,0_0_18px_rgba(245,185,13,0.35)]"
                      : "border-[#3a2f14]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="mb-3 block h-[10px]"
                    style={{ background: BAR_COLORS[index] }}
                  />
                  <span
                    className={`text-[11px] font-bold uppercase tracking-[0.12em] ${
                      active ? "text-[#ffd94d]" : "text-[#ff8a1e]"
                    }`}
                  >
                    LV {index + 1}
                  </span>
                  <h4 className="mt-2 text-[18px] font-semibold uppercase leading-[1.3] text-[#f7f1de]">
                    {level.name}
                  </h4>
                  <span className="mt-1 block text-[12px] font-bold uppercase tracking-[0.08em] text-[#ffd94d]">
                    {level.need}
                  </span>
                  <p className="mt-2 text-[14.5px] leading-[1.45] text-[#b3a888]">
                    Cashback de {resolved.cashbackPercent}% por pedido.
                    {extra ? ` ${extra}` : ""}
                  </p>
                </div>
              );
            })}
          </div>
          {source === "local-fallback" && (
            <div className="mt-6 text-center">
              <FallbackNotice />
            </div>
          )}
        </>
      )}
    </div>
  );
}
