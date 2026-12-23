import { PUBLIC_ROUTES } from "@/config/routes";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AlbumSection } from "@/components/home-rank/AlbumSection";
import { CatalogSection } from "@/components/home-rank/CatalogSection";
import { CoinsSection } from "@/components/home-rank/CoinsSection";
import { DeliveriesSection } from "@/components/home-rank/DeliveriesSection";
import { HomeHero } from "@/components/home-rank/HomeHero";
import { JourneySection } from "@/components/home-rank/JourneySection";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { RankSection } from "@/components/home-rank/RankSection";
import { SummonSection } from "@/components/home-rank/SummonSection";
import { VeteranSection } from "@/components/home-rank/VeteranSection";
import { piecesForRank, rankInfo } from "@/components/home-rank/ranks";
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

/**
 * Home "Rank": o card de colecionador é o centro da página. As peças e o
 * valor escolhidos no card definem os pontos, e o rank define a cor da
 * página, os valores do simulador e o degrau marcado na escada.
 */
export default function HomeRank() {
  const [price, setPrice] = useState(300);
  const coinsRules = useCoinsRules().data?.rules;
  const pricing = resolveNovaHomePricing(usePricingSettings());
  const pointsRules = (
    useCollectorSettings().data ?? DEFAULT_COLLECTOR_SETTINGS
  ).points;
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
      <HomeHero
        rank={rank}
        pieces={pieces}
        points={points}
        price={price}
        pointsRules={pointsRules}
        coinsRules={coinsRules}
        onPieces={setPieces}
        onPrice={(value) => {
          setPieces(pieces);
          setPrice(value);
        }}
        onRank={goToRank}
      />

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
              <Link className="hr-button" to={PUBLIC_ROUTES.homeRankQuote}>
                Pedir orçamento
              </Link>
              <a
                className="hr-link"
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noreferrer"
              >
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
