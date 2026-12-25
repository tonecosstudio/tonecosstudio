import { Link, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { homeRankAdminCollectionPath } from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useDeskCollections } from "@/hooks/useDeskCollections";
import type { DeskCollection } from "@/services/admin/desk/collections-desk-service";
import {
  addMonths,
  monthOf,
  monthShort,
  type CollectionState,
} from "@/services/collections/collection-calendar";
import { LoadError, Picture } from "../account/parts";
import { MonthDesk } from "./MonthDesk";
import { count, Empty } from "./parts";

const STATE: Record<CollectionState, string> = {
  draft: "Rascunho",
  soon: "Em breve",
  open: "Aberta",
  closed: "Encerrada",
};
const ORDER: CollectionState[] = ["open", "soon", "draft", "closed"];

/** Meses próximos de coleções no ar que ainda não têm personagem. */
export function urgentGaps(collections: DeskCollection[], ahead = 2) {
  const limit = addMonths(monthOf(new Date()), ahead);
  return collections
    .filter((item) => item.state === "open")
    .flatMap((collection) =>
      collection.items
        .filter(
          (item) =>
            !item.modelSlug &&
            !item.label &&
            item.month !== null &&
            item.month <= limit,
        )
        .map((item) => ({ collection, month: item.month! })),
    );
}

function Card({ collection }: { collection: DeskCollection }) {
  const gateway = useCatalogGateway();
  const known = collection.items.filter(
    (item) => item.modelSlug || item.label,
  ).length;
  const gap = urgentGaps([collection])[0];
  return (
    <li data-rank={collection.accent}>
      <Link to={homeRankAdminCollectionPath(collection.id)}>
        <header>
          <strong>{collection.name}</strong>
          <b>{STATE[collection.state]}</b>
        </header>
        <span className="ad-film" aria-hidden="true">
          {collection.items.map((item) => (
            <span key={item.id} data-empty={!item.modelSlug && !item.label}>
              {(item.modelSlug || item.label) && (
                <Picture
                  src={gateway?.mediaUrl(item.coverStorageKey) ?? null}
                  name={item.label ?? item.name ?? "?"}
                />
              )}
              <small>
                {item.month
                  ? monthShort(item.month).slice(0, 3)
                  : item.position}
              </small>
            </span>
          ))}
        </span>
        <span>
          {known} de {collection.items.length} com personagem,{" "}
          {count(collection.subscribers, "assinante", "assinantes")}
          {collection.state === "soon"
            ? `, ${count(collection.interested, "quer aviso", "querem aviso")}`
            : ""}
        </span>
        {gap && <em>{monthShort(gap.month)} está sem personagem</em>}
      </Link>
    </li>
  );
}

export function CollectionsDesk() {
  const [params, setParams] = useSearchParams();
  const { query, list, missing, refresh } = useDeskCollections();
  const monthly = params.get("ver") === "mes";
  if (query.isError)
    return <LoadError what="As coleções" retry={() => void query.refetch()} />;
  if (query.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando coleções"
      />
    );
  if (missing) {
    return (
      <p className="ad-locked">
        Montar coleções depende da atualização do banco, que está pronta mas
        ainda não foi aplicada. Até lá o site continua vendendo a Akatsuki como
        hoje.
      </p>
    );
  }
  return (
    <div className="ad-board">
      <div className="ad-tools">
        <div className="hr-chips" role="group" aria-label="Visão">
          <button
            type="button"
            aria-pressed={!monthly}
            onClick={() => setParams({}, { replace: true })}
          >
            Coleções
          </button>
          <button
            type="button"
            aria-pressed={monthly}
            onClick={() => setParams({ ver: "mes" }, { replace: true })}
          >
            Mês a mês
          </button>
        </div>
        <Link
          className="hr-button ad-new"
          to={homeRankAdminCollectionPath("nova")}
        >
          <Plus size={20} aria-hidden="true" />
          Nova coleção
        </Link>
      </div>
      {monthly ? (
        <MonthDesk collections={list} refresh={refresh} />
      ) : list.length === 0 ? (
        <Empty>
          Nenhuma coleção ainda. Crie a primeira ou marque modelos no Catálogo.
        </Empty>
      ) : (
        <ul className="ad-sagas">
          {[...list]
            .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state))
            .map((collection) => (
              <Card key={collection.id} collection={collection} />
            ))}
        </ul>
      )}
    </div>
  );
}
