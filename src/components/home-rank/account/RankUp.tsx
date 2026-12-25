import { useEffect, useRef, useState } from "react";
import type { CoinsRules } from "@/services/coins/coins-rules-service";
import {
  RANK_ORDER,
  type RankLetter,
  type RankPointsRules,
} from "@/services/collector/rank-points";
import { CollectorCard } from "../CollectorCard";
import { rankInfo } from "../ranks";
import { ShareCardButton } from "../ShareCardButton";

const key = (userId: string) => `tonart:rank-visto:${userId}`;
export const REPLAY = "tonart:rever-subida";

/** Cerimônia de subida: aparece uma vez, na primeira visita depois de subir. */
export function RankUp({
  userId,
  ready,
  rank,
  name,
  pieces,
  points,
  pointsRules,
  coinsRules,
}: {
  userId: string;
  /** Só compara depois que as peças carregaram, para não festejar à toa. */
  ready: boolean;
  rank: RankLetter;
  name: string;
  pieces: number;
  points: number;
  pointsRules: RankPointsRules;
  coinsRules?: CoinsRules;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [showing, setShowing] = useState(false);

  useEffect(() => {
    if (!ready) return;
    try {
      const seen = localStorage.getItem(key(userId)) as RankLetter | null;
      localStorage.setItem(key(userId), rank);
      if (seen && RANK_ORDER.indexOf(rank) > RANK_ORDER.indexOf(seen))
        setShowing(true);
    } catch {
      // Sem armazenamento não há como saber o rank anterior.
    }
  }, [ready, rank, userId]);
  useEffect(() => {
    const replay = () => setShowing(true);
    window.addEventListener(REPLAY, replay);
    return () => window.removeEventListener(REPLAY, replay);
  }, []);
  useEffect(() => {
    if (showing && !dialog.current?.open) dialog.current?.showModal();
  }, [showing]);

  const info = rankInfo(rank);
  return (
    <dialog
      ref={dialog}
      className="ac-up"
      data-rank={rank}
      aria-labelledby="ac-up-title"
      onClose={() => setShowing(false)}
    >
      {showing && (
        <div>
          <b className="ac-up-letter" aria-hidden="true">
            {rank}
          </b>
          <CollectorCard
            pieces={pieces}
            points={points}
            pointsRules={pointsRules}
            coinsRules={coinsRules}
            name={name}
          />
          <div className="ac-up-copy">
            <h2 id="ac-up-title">Você é rank {rank}</h2>
            <p>
              {info.level}
              {info.perk
                ? `. Vantagem do rank: ${info.perk.toLowerCase()}.`
                : "."}
            </p>
            <div className="hr-actions">
              <ShareCardButton
                rank={rank}
                name={name}
                pieces={pieces}
                points={points}
              />
              <button
                type="button"
                className="hr-link"
                onClick={() => dialog.current?.close()}
              >
                Continuar
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
