import { Link } from "react-router-dom";
import { CollectionFan } from "@/components/home-rank/AlbumSection";
import { rankQuotePath } from "@/components/home-rank/access";
import { stateText } from "@/components/home-rank/CollectionJoin";
import { PageTop } from "@/components/home-rank/PageTop";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { formatMoney, pieceLabel } from "@/components/home-rank/ranks";
import { homeRankCollectionPath } from "@/config/routes";
import { useCollections, useOffers } from "@/hooks/useCollections";
import { monthOf, monthShort, type Collection } from "@/services/collections/collection-calendar";

/** Um volume da estante: a lombada na cor da coleção e o que sai em cada mês. */
function Volume({ collection }: { collection: Collection }) {
  const { offers } = useOffers(collection);
  const single = offers.find((plan) => plan.pieces === 1);
  const best = offers.filter((plan) => plan.pieces > 1).at(-1);
  const now = monthOf(new Date());
  const revealed = collection.items.filter((item) => item.name && !item.hiddenNow);
  const open = collection.state === "open";
  return (
    <li data-rank={collection.accent} data-state={collection.state}>
      <Link to={homeRankCollectionPath(collection.slug)}>
        <div className="hr-volume-spine">
          <h3>{collection.name}</h3>
          <b>{stateText(collection)}</b>
          {collection.items.some((item) => item.coverStorageKey) ? (
            <CollectionFan collection={collection} />
          ) : (
            <span className="hr-fan hr-fan-sealed" aria-hidden="true">
              <span>?</span>
              <span>?</span>
              <span>?</span>
            </span>
          )}
        </div>
        <div className="hr-volume-body">
          {collection.description && <p>{collection.description}</p>}
          <dl>
            <div>
              <dt>Coleção</dt>
              <dd>
                {pieceLabel(collection.items.length)}
                {collection.scale ? `, escala ${collection.scale}` : ""}
              </dd>
            </div>
            {open && single && (
              <div>
                <dt>Qualquer avulsa</dt>
                <dd>{formatMoney(single.price)} no Pix</dd>
              </div>
            )}
            {open && best && (
              <div>
                <dt>Assinando {best.pieces}</dt>
                <dd>{formatMoney(best.price / best.pieces)} cada</dd>
              </div>
            )}
          </dl>
          <ol className="hr-volume-months" aria-label="Personagens por mês">
            {collection.items.map((item) => (
              <li key={item.id} data-now={item.month === now} data-shown={Boolean(item.name && !item.hiddenNow)}>
                {item.month ? monthShort(item.month) : item.position}
              </li>
            ))}
          </ol>
          <p className="hr-volume-names">
            {revealed.length > 0
              ? `Já revelados: ${revealed.slice(0, 4).map((item) => item.name).join(", ")}${revealed.length > 4 ? ` e mais ${revealed.length - 4}` : ""}.`
              : "Os personagens ainda serão revelados."}
          </p>
          <span className="hr-volume-go">{open ? "Ver calendário e assinar" : "Ver a coleção"}</span>
        </div>
      </Link>
    </li>
  );
}

const GROUPS = [
  { state: "open", title: "Abertas agora" },
  { state: "soon", title: "Chegando" },
  { state: "closed", title: "Encerradas" },
] as const;

/** Todas as coleções, das abertas às encerradas. */
export default function RankCollectionsPage() {
  const collections = useCollections();
  const list = collections.data ?? [];
  return (
    <RankChrome rank="A" title="Coleções" description="Coleções da Tonart: um tema, um personagem por mês e preço fixo.">
      <PageTop title="Um tema, um personagem por mês" figure="A">
        <p>Cada coleção tem calendário próprio e um preço fixo para qualquer peça. Assine e receba uma por vez, ou leve só a que você quer.</p>
      </PageTop>
      <section className="hr-section">
        <div className="hr-wrap">
          {collections.isPending ? (
            <p role="status">Abrindo as coleções…</p>
          ) : list.length === 0 ? (
            <div className="hr-empty">
              <p>Nenhuma coleção no ar agora. Você ainda pode pedir qualquer peça do catálogo.</p>
              <Link className="hr-button" to={rankQuotePath()}>
                Pedir orçamento
              </Link>
            </div>
          ) : (
            GROUPS.map(({ state, title }) => {
              const group = list.filter((item) => item.state === state);
              return group.length === 0 ? null : (
                <div key={state} className="hr-volume-group">
                  <h2>{title}</h2>
                  <ul className="hr-volumes">
                    {group.map((collection) => (
                      <Volume key={collection.id} collection={collection} />
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </div>
      </section>
    </RankChrome>
  );
}
