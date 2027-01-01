import {
  nextRank,
  RANK_ORDER,
  type RankPointsRules,
} from "@/services/collector/rank-points";
import type { ShelfPiece } from "@/hooks/useAccountData";
import { formatPoints } from "../ranks";
import { rankForPoints } from "@/services/collector/rank-points";
import { formatDate } from "./parts";

/** Pontos acumulados a cada peça recebida, com as linhas de cada rank. */
export function Evolution({
  pieces,
  rules,
}: {
  pieces: readonly ShelfPiece[];
  rules: RankPointsRules;
}) {
  const dated = pieces
    .filter((piece) => piece.receivedOn)
    .sort((a, b) => a.receivedOn!.localeCompare(b.receivedOn!));
  if (dated.length < 2) {
    return (
      <p className="hr-note">
        O gráfico aparece quando você tiver duas peças com data de recebimento.
      </p>
    );
  }
  const undated = pieces.filter((piece) => !piece.receivedOn);
  const base = undated.reduce((sum, piece) => sum + piece.points, 0);
  const start = Date.parse(dated[0].receivedOn!);
  const end = Math.max(
    Date.now(),
    Date.parse(dated[dated.length - 1].receivedOn!) + 1,
  );
  let total = base;
  const steps = dated.map((piece) => {
    total += piece.points;
    return {
      piece,
      total,
      x: ((Date.parse(piece.receivedOn!) - start) / (end - start)) * 100,
    };
  });
  const next = nextRank(rankForPoints(total, rules));
  const top = Math.max(total, next ? rules.minimum[next] : 0) * 1.08;
  const y = (value: number) => 100 - (value / top) * 100;
  const line = steps
    .map(
      (step, index) =>
        `${index === 0 ? `M0 ${y(base)}` : `H${step.x}`} V${y(step.total)}`,
    )
    .join(" ");
  const years = Array.from(
    { length: new Date(end).getFullYear() - new Date(start).getFullYear() },
    (_, index) => new Date(start).getFullYear() + index + 1,
  ).filter(
    // Ano que acabou de virar não cabe na ponta do gráfico.
    (year) => (Date.parse(`${year}-01-01`) - start) / (end - start) < 0.93,
  );
  return (
    <figure className="ac-chart">
      <div className="ac-plot">
        {RANK_ORDER.slice(1)
          .filter((letter) => rules.minimum[letter] <= top)
          .map((letter) => (
            <div
              key={letter}
              className="ac-level"
              style={{ top: `${y(rules.minimum[letter])}%` }}
            >
              <span>Rank {letter}</span>
            </div>
          ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path className="ac-area" d={`${line} H100 V100 H0 Z`} />
          <path className="ac-line" d={`${line} H100`} />
        </svg>
        {steps.map((step) => (
          <button
            key={step.piece.id}
            type="button"
            className="ac-dot"
            data-side={step.x > 60 ? "left" : "right"}
            aria-label={`${step.piece.title}, ${formatDate(step.piece.receivedOn!)}: ${formatPoints(step.total)}`}
            style={{ left: `${step.x}%`, top: `${y(step.total)}%` }}
          >
            <span>
              <b>{step.piece.title}</b>
              {formatDate(step.piece.receivedOn!)}: {formatPoints(step.total)}
            </span>
          </button>
        ))}
      </div>
      <div className="ac-years" aria-hidden="true">
        {years.map((year) => (
          <span
            key={year}
            style={{
              left: `${((Date.parse(`${year}-01-01`) - start) / (end - start)) * 100}%`,
            }}
          >
            {year}
          </span>
        ))}
      </div>
      <figcaption>
        Cada degrau é uma peça recebida.
        {undated.length > 0 &&
          ` ${undated.length === 1 ? "1 peça sem data entra" : `${undated.length} peças sem data entram`} desde o começo.`}
      </figcaption>
    </figure>
  );
}
