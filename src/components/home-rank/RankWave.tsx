import { useEffect, useState } from "react";
import type { RankLetter } from "@/services/collector/rank-points";

/** Fundo que troca de cor em onda, saindo de trás do card. */
export function RankWave({ rank }: { rank: RankLetter }) {
  const [under, setUnder] = useState(rank);
  useEffect(() => {
    const timer = window.setTimeout(() => setUnder(rank), 750);
    return () => window.clearTimeout(timer);
  }, [rank]);
  return (
    <div className="hr-wave" data-rank={under} aria-hidden="true">
      <div key={rank} data-rank={rank} data-moving={under !== rank}>
        <b>{rank}</b>
      </div>
    </div>
  );
}
