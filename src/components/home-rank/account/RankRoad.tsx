import type { CSSProperties } from "react";
import {
  RANK_ORDER,
  type RankPointsRules,
} from "@/services/collector/rank-points";
import { rankInfo, rankProgress } from "../ranks";

/** Trilha de E a S, com o ponto exato em que o cliente está. */
export function RankRoad({
  points,
  rules,
}: {
  points: number;
  rules: RankPointsRules;
}) {
  const progress = rankProgress(points, rules);
  const index = RANK_ORDER.indexOf(progress.letter);
  const position =
    ((index + (progress.next ? progress.ratio : 0)) / (RANK_ORDER.length - 1)) *
    100;
  return (
    <ol className="ac-road" style={{ "--at": position / 100 } as CSSProperties}>
      {RANK_ORDER.map((letter, i) => (
        <li
          key={letter}
          data-rank={letter}
          data-state={i < index ? "done" : i === index ? "now" : "next"}
          aria-current={i === index ? "step" : undefined}
        >
          <b>{letter}</b>
          <span>{rankInfo(letter).level}</span>
        </li>
      ))}
    </ol>
  );
}
