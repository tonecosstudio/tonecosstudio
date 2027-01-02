import type { CoinsRules } from "@/services/coins/coins-rules-service";
import {
  cashbackForRank,
  coinsOnSingleOrders,
  type RankLetter,
  type RankPointsRules,
} from "@/services/collector/rank-points";
import { formatPoints, GIFT, RANKS } from "./ranks";

/** Escada de ranks: ranks ainda não alcançados ficam em silhueta. Escolher um degrau atualiza o card e a página toda. */
export function RankSection({
  active,
  onSelect,
  pointsRules,
  coinsRules,
}: {
  active: RankLetter;
  onSelect: (letter: RankLetter) => void;
  pointsRules: RankPointsRules;
  coinsRules?: CoinsRules;
}) {
  const current = RANKS.findIndex((rank) => rank.letter === active);
  return (
    <section id="ranks" className="hr-section" aria-labelledby="hr-ranks">
      <div className="hr-wrap">
        <div className="hr-head">
          <h2 id="hr-ranks">Do rank E ao rank S</h2>
          <p>
            Cada peça que chega na sua casa vale{" "}
            {formatPoints(pointsRules.perPiece)}, mais{" "}
            {formatPoints(pointsRules.perReal)} por real. Assim, tanto a
            quantidade quanto o valor da coleção contam. As peças que você já
            recebeu também entram.
          </p>
        </div>
        <ol className="hr-ladder">
          {RANKS.map((rank, index) => (
            <li
              key={rank.letter}
              data-rank={rank.letter}
              data-locked={index > current}
            >
              <img src={rank.cutout.src} alt="" loading="lazy" />
              <button
                type="button"
                aria-pressed={rank.letter === active}
                onClick={() => onSelect(rank.letter)}
              >
                <b>{rank.letter}</b>
                <strong>{rank.level}</strong>
                <span>
                  {rank.letter === "E"
                    ? "Primeira peça"
                    : formatPoints(pointsRules.minimum[rank.letter])}
                </span>
                {coinsRules && coinsOnSingleOrders(coinsRules) && (
                  <span>
                    {cashbackForRank(rank.letter, coinsRules)}% de cashback
                  </span>
                )}
                {rank.perk && <span>{rank.perk}</span>}
              </button>
            </li>
          ))}
        </ol>
        <p className="hr-gift">
          <strong>{GIFT.title}</strong>
          {GIFT.text}
        </p>
      </div>
    </section>
  );
}
