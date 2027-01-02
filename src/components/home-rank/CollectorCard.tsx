import { useRef, type CSSProperties, type PointerEvent } from "react";
import {
  cashbackForRank,
  coinsOnSingleOrders,
  type RankPointsRules,
} from "@/services/collector/rank-points";
import type { CoinsRules } from "@/services/coins/coins-rules-service";
import { formatPoints, rankInfo, rankProgress } from "./ranks";

const SLOTS = 12;

/**
 * O card de colecionador. A peça é recortada da foto e salta para fora da
 * moldura; rank, peça e cor saem dos pontos. Trocar de rank gira o card.
 */
export function CollectorCard({
  pieces,
  points,
  pointsRules,
  coinsRules,
  name,
  onNameChange,
}: {
  pieces: number;
  points: number;
  pointsRules: RankPointsRules;
  coinsRules?: CoinsRules;
  name: string;
  /** Sem ele, o nome é só leitura (card da conta). */
  onNameChange?: (name: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const progress = rankProgress(points, pointsRules);
  const rank = rankInfo(progress.letter);
  const filled = Math.floor(progress.ratio * SLOTS);

  const tilt = (event: PointerEvent<HTMLDivElement>) => {
    const card = ref.current;
    if (!card || event.pointerType === "touch") return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    card.style.setProperty("--rx", `${(0.5 - y) * 16}deg`);
    card.style.setProperty("--ry", `${(x - 0.5) * 24}deg`);
    card.style.setProperty("--gx", `${x * 100}%`);
    card.style.setProperty("--gy", `${y * 100}%`);
  };
  const settle = () => {
    for (const key of ["--rx", "--ry", "--gx", "--gy"]) {
      ref.current?.style.removeProperty(key);
    }
  };

  return (
    <div className="hr-card-stage" onPointerMove={tilt} onPointerLeave={settle}>
      <div ref={ref} className="hr-card" data-rank={rank.letter}>
        <div key={rank.letter} className="hr-card-spin">
          <div className="hr-card-back" aria-hidden="true">
            <b>TONART STUDIO</b>
          </div>
          <div className="hr-card-base">
            <b className="hr-card-letter" aria-hidden="true">
              {rank.letter}
            </b>
            <i className="hr-card-foil" aria-hidden="true" />
          </div>
          <img
            className="hr-card-figure"
            src={rank.cutout.src}
            alt={rank.photo.alt}
            {...{ fetchpriority: "high" }}
            style={
              {
                "--h": `${rank.cutout.height}%`,
                "--x": `${rank.cutout.shift}%`,
              } as CSSProperties
            }
          />
          <div className="hr-card-plate">
            {onNameChange ? (
              <input
                aria-label="Seu nome no card"
                value={name}
                maxLength={18}
                placeholder="Escreva seu nome"
                autoComplete="off"
                onChange={(event) => onNameChange(event.target.value)}
              />
            ) : (
              <strong>{name || "Seu nome"}</strong>
            )}
            <p>
              Rank {rank.letter}, {rank.level}
            </p>
            <dl>
              <div>
                <dt>Peças</dt>
                <dd>{pieces}</dd>
              </div>
              <div>
                <dt>Pontos</dt>
                <dd>{Math.round(points).toLocaleString("pt-BR")}</dd>
              </div>
              {coinsRules && coinsOnSingleOrders(coinsRules) && (
                <div>
                  <dt>Cashback</dt>
                  <dd>{cashbackForRank(rank.letter, coinsRules)}%</dd>
                </div>
              )}
            </dl>
            <div className="hr-bar" aria-hidden="true">
              {Array.from({ length: SLOTS }, (_, index) => (
                <i key={index} data-filled={index < filled} />
              ))}
            </div>
            <footer>
              <small aria-live="polite">
                {progress.next
                  ? `Faltam ${formatPoints(progress.missing)} para o rank ${progress.next}`
                  : "Rank máximo"}
              </small>
              <b>TONART STUDIO</b>
            </footer>
          </div>
          <i className="hr-card-glare" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
