import { useState } from "react";
import { Link } from "react-router-dom";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { homeRankCollectionPath } from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCollections } from "@/hooks/useCollections";
import type { Collection } from "@/services/collections/collection-calendar";
import { collectionPayment } from "@/services/collector/collection-payment";
import { CollectionCalendar } from "./CollectionCalendar";
import { CollectionJoin, stateText, usePlanChoice } from "./CollectionJoin";
import { pieceLabel } from "./ranks";

/** Capas lacradas até a vitrine ter três coleções; não prometem tema. */
const SEALED = ["C", "D"] as const;
const SHELF = 3;

/** Leque com as primeiras peças reveladas. */
export function CollectionFan({ collection }: { collection: Collection }) {
  const gateway = useCatalogGateway();
  const art = collection.items.filter((item) => item.coverStorageKey).slice(0, 3);
  if (art.length === 0) return null;
  return (
    <span className="hr-fan" aria-hidden="true">
      {art.map((item) => (
        <span key={item.id}>
          <CanonicalCatalogImage src={gateway?.mediaUrl(item.coverStorageKey) ?? null} alt="" imageClassName="h-full w-full object-cover" fallbackLabel="" />
        </span>
      ))}
    </span>
  );
}

/**
 * Coleções da vitrine. A Tonart escolhe o tema, os modelos e o mês de cada
 * personagem no painel; o cliente assina e recebe uma peça por vez.
 */
export function AlbumSection() {
  const { data = [] } = useCollections();
  const collections = data.filter((item) => item.state !== "closed");
  const [chosen, setChosen] = useState<string | null>(null);
  const collection = collections.find((item) => item.id === chosen) ?? collections[0];
  const choice = usePlanChoice(collection);
  const { plan, single, mode, payment, schedule } = choice;
  const discount =
    plan && single ? Math.round((1 - collectionPayment(plan, mode, payment).total / (plan.pieces * single.price)) * 100) : 0;
  const summary = [
    `${plan?.pieces ?? 0} de ${pieceLabel(collection?.items.length ?? 0)}`,
    discount > 0 ? `${discount}% mais em conta que avulsa` : "",
    plan?.bonusCoins ? `com ${plan.bonusCoins} Coins de bônus` : "",
  ].filter(Boolean);

  return (
    <section id="colecoes" className="hr-section" aria-labelledby="hr-album">
      <div className="hr-wrap">
        <div className="hr-head">
          <h2 id="hr-album">Assine uma coleção</h2>
          <p>
            Nós escolhemos o tema e um personagem para cada mês. Você assina por um preço fixo, menor que o da peça
            avulsa, e recebe uma peça por vez.
          </p>
        </div>

        <ul className="hr-shelf" data-many={collections.length > 1} aria-label="Coleções">
          {collections.map((item) => (
            <li key={item.id} data-rank={item.accent}>
              <button type="button" aria-pressed={item.id === collection?.id} onClick={() => setChosen(item.id)}>
                <strong>{item.name}</strong>
                <span>
                  {pieceLabel(item.items.length)}
                  {item.scale ? `, escala ${item.scale}` : ""}
                </span>
                <b>{stateText(item)}</b>
                <CollectionFan collection={item} />
              </button>
            </li>
          ))}
          {SEALED.slice(0, Math.max(0, SHELF - collections.length)).map((rank) => (
            <li key={rank} data-rank={rank} className="hr-sealed">
              <strong>Próxima coleção</strong>
              <span>Tema em definição</span>
            </li>
          ))}
        </ul>

        {collection && (
          <div className="hr-album" data-rank={collection.accent}>
            <div>
              <h3>{collection.state === "open" ? `${collection.name}: quantas peças você quer?` : collection.name}</h3>
              {collection.state === "soon" && collection.description && <p>{collection.description}</p>}
              <CollectionJoin key={collection.id} collection={collection} choice={choice} />
            </div>
            <div className="hr-binder">
              <CollectionCalendar compact items={collection.items} schedule={schedule} />
              {collection.state === "open" && plan && <p aria-live="polite">{summary.join(", ")}</p>}
              <Link className="hr-link" to={homeRankCollectionPath(collection.slug)}>
                Ver o calendário completo
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
