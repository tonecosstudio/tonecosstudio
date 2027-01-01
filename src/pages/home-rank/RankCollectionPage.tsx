import { Link, useParams } from "react-router-dom";
import { CollectionFan } from "@/components/home-rank/CollectionFan";
import { CollectionCalendar } from "@/components/home-rank/CollectionCalendar";
import {
  CollectionJoin,
  stateText,
  usePlanChoice,
} from "@/components/home-rank/CollectionJoin";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { formatMoney, pieceLabel } from "@/components/home-rank/ranks";
import { homeRankCollectionPath, PUBLIC_ROUTES } from "@/config/routes";
import { useCollections } from "@/hooks/useCollections";
import {
  monthLong,
  monthName,
  monthOf,
} from "@/services/collections/collection-calendar";
import { collectionPayment } from "@/services/collector/collection-payment";

/** Página da coleção: calendário dos personagens e montagem da assinatura. */
export default function RankCollectionPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const collections = useCollections();
  const collection = collections.data?.find((item) => item.slug === slug);
  const choice = usePlanChoice(collection);
  const others =
    collections.data?.filter(
      (item) => item.slug !== slug && item.state !== "closed",
    ) ?? [];

  if (!collection) {
    return (
      <RankChrome
        rank="S"
        title="Coleção"
        description="Coleções por assinatura da TONART Studio."
      >
        <section className="hr-section">
          <div className="hr-wrap">
            {collections.isPending ? (
              <p role="status">Abrindo a coleção…</p>
            ) : (
              <div className="hr-empty">
                <h1>Essa coleção não está mais no ar.</h1>
                <Link
                  className="hr-button"
                  to={PUBLIC_ROUTES.homeRankCollections}
                >
                  Ver as coleções abertas
                </Link>
              </div>
            )}
          </div>
        </section>
      </RankChrome>
    );
  }

  const { plan, mode, payment, schedule } = choice;
  const months = collection.items.flatMap((item) => item.month ?? []).sort();
  const now = monthOf(new Date());
  const current = collection.items.find(
    (item) => item.month === now && item.name,
  );
  const next = collection.items.find(
    (item) => item.month !== null && item.month > now,
  );
  const cost = plan ? collectionPayment(plan, mode, payment) : null;
  const facts = [
    ["Peças", pieceLabel(collection.items.length)],
    ["Escala", collection.scale ?? "A confirmar"],
    [
      "Período",
      months.length > 0
        ? `${monthLong(months[0])} a ${monthLong(months.at(-1)!)}`
        : "Uma peça por mês",
    ],
    ["Assinaturas", stateText(collection)],
  ];

  return (
    <RankChrome
      rank={collection.accent}
      title={`Coleção ${collection.name}`}
      description={
        collection.description ??
        `Coleção ${collection.name}: um personagem por mês, por preço fixo.`
      }
    >
      <section className="hr-saga">
        <div className="hr-wrap">
          <div>
            <h1>{collection.name}</h1>
            {collection.description && <p>{collection.description}</p>}
          </div>
          <CollectionFan collection={collection} />
          <dl>
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section className="hr-section" aria-labelledby="hr-calendar">
        <div className="hr-wrap">
          <div className="hr-head">
            <h2 id="hr-calendar">Quem sai em cada mês</h2>
            <p>
              {current
                ? `Neste mês é a vez de ${current.name}.`
                : next
                  ? next.name && !next.hiddenNow
                    ? `O próximo é ${next.name}, em ${monthName(next.month!)}.`
                    : `O próximo sai em ${monthName(next.month!)}.`
                  : "Os personagens aparecem aqui conforme forem revelados."}
              {schedule.length > 0 &&
                " Os cards acesos são os do plano que você escolher abaixo."}
            </p>
          </div>
          <CollectionCalendar items={collection.items} schedule={schedule} />
        </div>
      </section>
      <section className="hr-section hr-white" aria-labelledby="hr-join">
        <div className="hr-wrap hr-saga-join">
          <div>
            <h2 id="hr-join">
              {collection.state === "open" && collection.slotsLeft !== 0
                ? "Monte sua assinatura"
                : stateText(collection)}
            </h2>
            <CollectionJoin collection={collection} choice={choice} />
          </div>
          {schedule.length > 0 && cost && (
            <div>
              <h3>O que chega para você</h3>
              <ol className="hr-arrivals">
                {schedule.map(({ item, month }) => (
                  <li key={item.id}>
                    <b>{monthName(month)}</b>
                    <span>
                      {item.hiddenNow
                        ? "Personagem em segredo"
                        : (item.name ?? "Personagem a revelar")}
                    </span>
                    {mode === "monthly" && (
                      <em>{formatMoney(cost.installment)}</em>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </section>
      {others.length > 0 && (
        <section className="hr-section" aria-labelledby="hr-more">
          <div className="hr-wrap">
            <h2 id="hr-more">Outras coleções</h2>
            <ul className="hr-sagas">
              {others.map((item) => (
                <li key={item.id} data-rank={item.accent}>
                  <Link to={homeRankCollectionPath(item.slug)}>
                    <strong>{item.name}</strong>
                    <span>{stateText(item)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </RankChrome>
  );
}
