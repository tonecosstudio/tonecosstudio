import { useState } from "react";
import { Link } from "react-router-dom";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import { homeRankModelPath } from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCatalogUniverses } from "@/hooks/useCatalogUniverses";
import type { PublicCatalogModel } from "@/services/catalog/public-catalog-gateway";
import { ChooseButton } from "./ModelCard";
import { WishButton } from "./WishButton";

const HAND = 3;
const PAGE = 48;
/** Páginas puladas ao acaso, para não sair sempre o começo do catálogo. */
const MAX_JUMPS = 3;
const pick = <T,>(list: readonly T[]) =>
  list[Math.floor(Math.random() * list.length)];

type Gateway = NonNullable<ReturnType<typeof useCatalogGateway>>;

async function draw(
  gateway: Gateway,
  category: string,
  seen: ReadonlySet<string>,
) {
  let page = await gateway.listPage({ category, limit: PAGE });
  for (
    let jumps = Math.floor(Math.random() * (MAX_JUMPS + 1));
    jumps > 0 && page.nextCursor;
    jumps--
  ) {
    page = await gateway.listPage({
      category,
      limit: PAGE,
      cursor: page.nextCursor,
    });
  }
  const pool = page.items.filter(
    (model) => model.coverStorageKey && !seen.has(model.id),
  );
  const bag = pool.length >= HAND ? pool : page.items;
  const hand: PublicCatalogModel[] = [];
  while (hand.length < Math.min(HAND, bag.length)) {
    const model = pick(bag);
    if (!hand.includes(model)) hand.push(model);
  }
  return hand;
}

/** Tira 3 cards do catálogo ao acaso: um jeito de achar o que não se procurava. */
export function SummonSection() {
  const gateway = useCatalogGateway();
  const [category, setCategory] = useState("");
  const [hand, setHand] = useState<PublicCatalogModel[]>([]);
  const [round, setRound] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const [state, setState] = useState<"idle" | "drawing" | "open" | "failed">(
    "idle",
  );
  const categories = useCatalogUniverses();
  const options = (categories.data ?? []).filter((item) => item.count >= HAND);

  const summon = async () => {
    if (!gateway || state === "drawing" || options.length === 0) return;
    setState("drawing");
    try {
      const [next] = await Promise.all([
        draw(gateway, category || pick(options).id, seen),
        new Promise((resolve) => window.setTimeout(resolve, 450)),
      ]);
      setHand(next);
      setSeen(
        (current) => new Set([...current, ...next.map((model) => model.id)]),
      );
      setRound((value) => value + 1);
      setState(next.length > 0 ? "open" : "failed");
    } catch {
      setState("failed");
    }
  };
  if (gateway === null || categories.isError) return null;

  return (
    <section className="hr-section hr-summon" aria-labelledby="hr-summon">
      <div className="hr-wrap">
        <div>
          <h2 id="hr-summon">Deixe os cards escolherem</h2>
          <p className="hr-lead">
            Tire três peças ao acaso do catálogo inteiro. Às vezes a próxima da
            estante é uma que você nem lembrava que queria.
          </p>
          <label>
            De qual universo?
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">Surpresa</option>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="hr-button hr-button-gold"
            disabled={state === "drawing" || options.length === 0}
            onClick={() => void summon()}
          >
            {state === "drawing"
              ? "Embaralhando…"
              : hand.length > 0
                ? "Tirar outros 3"
                : "Tirar 3 cards"}
          </button>
          {state === "failed" && (
            <p role="alert">Os cards não vieram desta vez. Tente de novo.</p>
          )}
        </div>
        <ul className="hr-hand" data-state={state} aria-live="polite">
          {Array.from({ length: HAND }, (_, index) => {
            const model = state === "open" ? hand[index] : undefined;
            return (
              <li key={`${round}-${index}`} data-open={model !== undefined}>
                <div className="hr-hand-card">
                  <div className="hr-hand-back" aria-hidden="true">
                    <b>TONART STUDIO</b>
                  </div>
                  {model && (
                    <div className="hr-hand-front">
                      <Link to={homeRankModelPath(model.slug)}>
                        <CanonicalCatalogImage
                          src={gateway.mediaUrl(model.coverStorageKey)}
                          alt={`Referência visual de ${model.name}`}
                          imageClassName="h-full w-full object-cover"
                        />
                        <strong>
                          {catalogModelDisplayName(model)}
                          <span>{model.franchise}</span>
                        </strong>
                      </Link>
                      <WishButton model={model} />
                      <ChooseButton model={model} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
