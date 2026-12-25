import { useState } from "react";
import { Link } from "react-router-dom";
import { homeRankAdminCollectionPath } from "@/config/routes";
import { useDeskAction } from "@/hooks/useDesk";
import { useDeskCollections } from "@/hooks/useDeskCollections";
import {
  placeModels,
  saveCollection,
  type DeskCollection,
} from "@/services/admin/desk/collections-desk-service";
import {
  MAX_ITEMS,
  monthName,
} from "@/services/collections/collection-calendar";
import type { CatalogRow } from "@/services/admin/desk/catalog-desk-service";
import { count, Fail } from "./parts";

export type PickedModel = Pick<
  CatalogRow,
  "slug" | "name" | "franchise" | "coverStorageKey"
>;
const filled = (collection: DeskCollection) =>
  collection.items.filter((item) => item.modelSlug || item.label).length;

/** Põe um ou vários modelos do catálogo em uma coleção, no próximo mês livre. */
export function AddToCollection({
  models,
  onDone,
}: {
  models: PickedModel[];
  onDone?: () => void;
}) {
  const { query, list, missing, refresh } = useDeskCollections();
  const { busy, error, run } = useDeskAction();
  const [result, setResult] = useState<{ text: string; id: string } | null>(
    null,
  );
  const available = list.filter((item) => item.state !== "closed");

  const add = (target: DeskCollection) =>
    void run(async () => {
      const { collection, added } = placeModels(target, models, MAX_ITEMS);
      const last = collection.items
        .filter((item) => models.some((model) => model.slug === item.modelSlug))
        .at(-1);
      if (added > 0) {
        await saveCollection(collection);
        await refresh();
      }
      const left = models.length - added;
      setResult({
        id: target.id,
        text:
          added === 0
            ? `Nada mudou: ${target.name} já tem ${models.length === 1 ? "esse modelo" : "esses modelos"} ou está cheia.`
            : `${added === 1 && last?.month ? `Entrou em ${target.name}, em ${monthName(last.month)}.` : `${count(added, "modelo entrou", "modelos entraram")} em ${target.name}.`}${left > 0 ? ` ${count(left, "ficou", "ficaram")} de fora.` : ""}`,
      });
      onDone?.();
    });

  if (missing)
    return (
      <p className="ad-locked">
        As coleções dependem da atualização do banco, que está pronta mas ainda
        não foi aplicada.
      </p>
    );
  if (query.isPending) return <p role="status">Carregando coleções…</p>;
  return (
    <div className="ad-add">
      {result ? (
        <p className="hr-ok" role="status">
          {result.text}{" "}
          <Link className="hr-link" to={homeRankAdminCollectionPath(result.id)}>
            Abrir a coleção
          </Link>
        </p>
      ) : (
        <>
          <p>
            <b>Em qual coleção?</b> Entra no primeiro mês sem personagem.
          </p>
          <div className="ad-add-list">
            {available.map((item) => (
              <button
                key={item.id}
                type="button"
                data-rank={item.accent}
                disabled={busy}
                onClick={() => add(item)}
              >
                <strong>{item.name}</strong>
                <span>
                  {filled(item)} de {item.items.length}
                </span>
              </button>
            ))}
            <Link
              className="ad-add-new"
              to={`${homeRankAdminCollectionPath("nova")}?modelos=${models.map((model) => model.slug).join(",")}`}
            >
              Criar coleção com{" "}
              {models.length === 1 ? "este" : `estes ${models.length}`}
            </Link>
          </div>
        </>
      )}
      <Fail
        text={
          error || (query.isError ? "As coleções não carregaram agora." : "")
        }
      />
    </div>
  );
}
