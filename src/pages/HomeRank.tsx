import { useState } from "react";
import { Search } from "lucide-react";
import { Link } from "react-router-dom";
import { AlbumSection } from "@/components/home-rank/AlbumSection";
import { CatalogSection } from "@/components/home-rank/CatalogSection";
import { CoinsSection } from "@/components/home-rank/CoinsSection";
import { CollectorCard } from "@/components/home-rank/CollectorCard";
import { DeliveriesSection } from "@/components/home-rank/DeliveriesSection";
import { JourneySection } from "@/components/home-rank/JourneySection";
import { rankQuotePath } from "@/components/home-rank/access";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { openQuickSearch } from "@/components/home-rank/QuickSearch";
import { RankWave } from "@/components/home-rank/RankWave";
import { RankSection } from "@/components/home-rank/RankSection";
import { ShareCardButton } from "@/components/home-rank/ShareCardButton";
import { SummonSection } from "@/components/home-rank/SummonSection";
import { VeteranSection } from "@/components/home-rank/VeteranSection";
import {
  formatMoney,
  piecesForRank,
  rankInfo,
  RANKS,
} from "@/components/home-rank/ranks";
import { resolveNovaHomePricing } from "@/components/nova-home/novaHomePricing";
import { BRAND_NAME } from "@/config/brand";
import { useCoinsRules } from "@/hooks/useCoinsRules";
import { useCollectorSettings } from "@/hooks/useCollector";
import { usePricingSettings } from "@/hooks/usePricingSettings";
import { DEFAULT_COLLECTOR_SETTINGS } from "@/services/collector/collector-settings-service";
import {
  pointsForPiece,
  rankForPoints,
  type RankLetter,
} from "@/services/collector/rank-points";

const INSTAGRAM_URL = "https://www.instagram.com/tonecosstudios/";
const PIECE_PRICES = [100, 300, 500, 1000];

/**
 * Home "Rank": o card de colecionador é o centro da página. As peças e o
 * valor escolhidos no card definem os pontos, e o rank define a cor da
 * página, os valores do simulador e o degrau marcado na escada.
 */
export default function HomeRank() {
  const [name, setName] = useState("");
  const [price, setPrice] = useState(300);
  const coinsRules = useCoinsRules().data?.rules;
  const pricing = resolveNovaHomePricing(usePricingSettings());
  const pointsRules = (useCollectorSettings().data ?? DEFAULT_COLLECTOR_SETTINGS)
    .points;
  const maxPieces = Math.max(
    ...PIECE_PRICES.map((value) => piecesForRank("S", value, pointsRules)),
  );
  const [chosenPieces, setPieces] = useState<number | null>(null);
  const pieces = chosenPieces ?? piecesForRank("S", price, pointsRules);
  const points = pieces * pointsForPiece(price, pointsRules);
  const rank = rankForPoints(points, pointsRules);
  const goToRank = (letter: RankLetter) =>
    setPieces(piecesForRank(letter, price, pointsRules));

  return (
    <RankChrome
      rank={rank}
      title={BRAND_NAME}
      description="Estatuetas colecionáveis com pintura feita à mão, sob encomenda. Escolha no catálogo, peça seu orçamento e suba de rank a cada peça."
    >
      <section id="inicio" className="hr-hero">
        <RankWave rank={rank} />
        <div className="hr-wrap">
          <div className="hr-hero-copy">
            <h1>Sua estante define o seu rank</h1>
            <p>
              Estatuetas de anime, games e quadrinhos sob encomenda, com pintura
              feita à mão. Cada peça recebida sobe o seu card.
            </p>
            <button type="button" className="hr-ask" onClick={openQuickSearch}>
              <Search size={24} strokeWidth={2.5} aria-hidden="true" />
              Quem falta na sua estante?
            </button>
            <p className="hr-hero-note">Mais de 23 mil modelos no catálogo</p>
          </div>

          <div className="hr-hero-card">
            <CollectorCard
              pieces={pieces}
              points={points}
              pointsRules={pointsRules}
              coinsRules={coinsRules}
              name={name}
              onNameChange={setName}
            />
            <div className="hr-control">
              <div role="group" aria-label="Ir direto para um rank">
                {RANKS.map((item) => (
                  <button
                    key={item.letter}
                    type="button"
                    data-rank={item.letter}
                    aria-label={`Rank ${item.letter}`}
                    aria-pressed={item.letter === rank}
                    onClick={() => goToRank(item.letter)}
                  >
                    {item.letter}
                  </button>
                ))}
              </div>
              <label htmlFor="hr-pieces">
                Com <output htmlFor="hr-pieces">{pieces}</output> {pieces === 1 ? "peça" : "peças"} de
              </label>
              <select
                id="hr-price"
                aria-label="Valor médio de cada peça"
                value={price}
                onChange={(event) => {
                  setPieces(pieces);
                  setPrice(Number(event.target.value));
                }}
              >
                {PIECE_PRICES.map((value) => (
                  <option key={value} value={value}>
                    {formatMoney(value)}
                  </option>
                ))}
              </select>
              <input
                id="hr-pieces"
                type="range"
                min={1}
                max={maxPieces}
                value={pieces}
                aria-valuetext={`${pieces}, rank ${rank}`}
                onChange={(event) => setPieces(Number(event.target.value))}
              />
              <ShareCardButton className="hr-link hr-share-link" rank={rank} name={name} pieces={pieces} points={points} />
            </div>
          </div>
        </div>
      </section>

      <CatalogSection />
      <SummonSection />
      <JourneySection depositTiers={pricing?.depositTiers} />
      <RankSection
        active={rank}
        onSelect={goToRank}
        pointsRules={pointsRules}
        coinsRules={coinsRules}
      />
      <AlbumSection />
      <CoinsSection rank={rank} rules={coinsRules} pricing={pricing} />
      <DeliveriesSection />
      <VeteranSection />

      <section className="hr-final" aria-labelledby="hr-final">
        <div className="hr-wrap">
          <div>
          <h2 id="hr-final">Não achou o personagem? Conte pra gente</h2>
          <p>Mande uma imagem ou só o nome. Respondemos com valor e prazo.</p>
          <div className="hr-actions">
            <Link className="hr-button" to={rankQuotePath()}>
              Pedir orçamento
            </Link>
            <a className="hr-link" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
              Falar no Instagram
            </a>
          </div>
          </div>
          <img src={rankInfo("A").cutout.src} alt="" loading="lazy" />
        </div>
      </section>
    </RankChrome>
  );
}
