import { useState, type CSSProperties } from "react";
import { Search } from "lucide-react";
import { Link } from "react-router-dom";
import { PUBLIC_ROUTES } from "@/config/routes";
import type { CoinsRules } from "@/services/coins/coins-rules-service";
import type {
  RankLetter,
  RankPointsRules,
} from "@/services/collector/rank-points";
import { CollectorCard } from "./CollectorCard";
import { openQuickSearch } from "./QuickSearch";
import { formatMoney, piecesForRank, RANKS } from "./ranks";
import { RankWave } from "./RankWave";
import { ShareCardButton } from "./ShareCardButton";
import "./home-hero.css";

export const PIECE_PRICES = [100, 300, 500, 1000];

/** Lugar de cada card no leque: o da frente é 0, os outros abrem para os lados. */
function fanPlace(index: number, active: number): number {
  const place = (index - active + RANKS.length) % RANKS.length;
  return place > RANKS.length / 2 ? place - RANKS.length : place;
}

/**
 * Abertura da home: os seis ranks abertos em leque, com o do visitante na
 * frente. A barra de baixo monta a estante; o rank muda o leque e as cores.
 */
export function HomeHero({
  rank,
  pieces,
  points,
  price,
  pointsRules,
  coinsRules,
  onPieces,
  onPrice,
  onRank,
}: {
  rank: RankLetter;
  pieces: number;
  points: number;
  price: number;
  pointsRules: RankPointsRules;
  coinsRules?: CoinsRules;
  onPieces: (pieces: number) => void;
  onPrice: (price: number) => void;
  onRank: (letter: RankLetter) => void;
}) {
  const [name, setName] = useState("");
  const active = RANKS.findIndex((item) => item.letter === rank);
  const needed = (letter: RankLetter) =>
    piecesForRank(letter, price, pointsRules);
  // Sobra um trecho depois do rank S, para a estante continuar crescendo.
  const max = Math.max(Math.ceil(needed("S") * 1.12), pieces);
  const position = (count: number) => (count - 1) / (max - 1);

  return (
    <section id="inicio" className="hr-arena">
      <RankWave rank={rank} />
      <div className="hr-wrap hr-arena-main">
        <div className="hr-arena-title">
          <h1>Seu herói saiu da tela</h1>
          <p>Estatuetas de anime, games e quadrinhos, pintadas à mão.</p>
        </div>

        <div className="hr-lineup">
          {RANKS.map((item, index) => {
            const place = fanPlace(index, active);
            return (
              <button
                key={item.letter}
                type="button"
                className="hr-lineup-card"
                data-rank={item.letter}
                aria-label={`${item.letter} ${item.level}, ver este rank`}
                tabIndex={place === 0 ? -1 : undefined}
                aria-hidden={place === 0 || undefined}
                style={
                  {
                    "--place": place,
                    "--depth": Math.abs(place),
                    "--h": `${item.cutout.height}%`,
                    "--x": `${item.cutout.shift}%`,
                    zIndex: 5 - Math.abs(place),
                  } as CSSProperties
                }
                onClick={() => onRank(item.letter)}
              >
                <span className="hr-lineup-face">
                  <b>{item.letter}</b>
                </span>
                <img
                  src={item.cutout.src}
                  alt=""
                  decoding="async"
                  {...{ fetchpriority: place === 0 ? "high" : "low" }}
                />
                <span className="hr-lineup-name">{item.level}</span>
              </button>
            );
          })}
          <div className="hr-lineup-front">
            <CollectorCard
              pieces={pieces}
              points={points}
              pointsRules={pointsRules}
              coinsRules={coinsRules}
              name={name}
              onNameChange={setName}
            />
          </div>
        </div>

        <div className="hr-arena-start">
          <button
            type="button"
            className="hr-arena-search"
            onClick={openQuickSearch}
          >
            <Search size={26} strokeWidth={2.5} aria-hidden="true" />
            <span>Busque um personagem</span>
            <b>Buscar</b>
          </button>
          <p>
            São mais de 21 mil modelos.{" "}
            <Link className="hr-link" to={PUBLIC_ROUTES.homeRankCatalog}>
              Ver o catálogo
            </Link>
          </p>
        </div>
      </div>

      <div className="hr-climb">
        <div className="hr-wrap">
          <div className="hr-climb-count">
            <h2>Qual seria o seu rank?</h2>
            <label htmlFor="hr-pieces">
              <output htmlFor="hr-pieces">{pieces}</output>{" "}
              {pieces === 1 ? "peça" : "peças"} de
            </label>
            <select
              id="hr-price"
              aria-label="Valor médio de cada peça"
              value={price}
              onChange={(event) => onPrice(Number(event.target.value))}
            >
              {PIECE_PRICES.map((value) => (
                <option key={value} value={value}>
                  {formatMoney(value)}
                </option>
              ))}
            </select>
          </div>
          <div
            className="hr-climb-track"
            style={{ "--fill": position(pieces) } as CSSProperties}
          >
            <div role="group" aria-label="Ir direto para um rank">
              {RANKS.map((item) => (
                <button
                  key={item.letter}
                  type="button"
                  data-rank={item.letter}
                  aria-label={`Rank ${item.letter}, a partir de ${needed(item.letter)} ${needed(item.letter) === 1 ? "peça" : "peças"}`}
                  aria-pressed={item.letter === rank}
                  onClick={() => onRank(item.letter)}
                >
                  {item.letter}
                </button>
              ))}
            </div>
            <input
              id="hr-pieces"
              type="range"
              min={1}
              max={max}
              value={pieces}
              aria-valuetext={`${pieces}, rank ${rank}`}
              onChange={(event) => onPieces(Number(event.target.value))}
            />
          </div>
          <ShareCardButton
            className="hr-climb-share"
            rank={rank}
            name={name}
            pieces={pieces}
            points={points}
          />
        </div>
      </div>
    </section>
  );
}
