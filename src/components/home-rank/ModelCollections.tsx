import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import { homeRankCollectionPath } from "@/config/routes";
import { useCollections } from "@/hooks/useCollections";
import { useCollectorSession } from "@/hooks/useCollectorSession";
import { hasTonecosAdminAccess } from "@/services/auth/tonecos-admin-access";
import type { PublicCatalogModel } from "@/services/catalog/public-catalog-gateway";
import { isDeskExample } from "@/services/admin/desk/example-mode";
import { monthName } from "@/services/collections/collection-calendar";
import "./admin/admin.css";

// Só quem é admin baixa esta parte.
const AddToCollection = lazy(() => import("./admin/AddToCollection").then((module) => ({ default: module.AddToCollection })));

/** Coleções que trazem esta peça e, para o admin, o atalho de incluir em uma. */
export function ModelCollections({ model }: { model: PublicCatalogModel }) {
  const [open, setOpen] = useState(false);
  const collections = useCollections();
  const session = useCollectorSession();
  const admin = useQuery({
    queryKey: ["rank-is-admin", session.data?.id],
    queryFn: () => (isDeskExample() ? true : hasTonecosAdminAccess()),
    enabled: Boolean(session.data),
    retry: false,
    staleTime: 5 * 60_000,
  });
  const found = (collections.data ?? []).flatMap((collection) => {
    const item = collection.items.find((entry) => entry.modelSlug === model.slug);
    return item && collection.state !== "closed" ? [{ collection, item }] : [];
  });
  return (
    <>
      {found.map(({ collection, item }) => (
        <Link key={collection.id} className="hr-in-saga" data-rank={collection.accent} to={homeRankCollectionPath(collection.slug)}>
          <Layers size={22} aria-hidden="true" />
          <span>
            <b>Faz parte da coleção {collection.name}</b>
            {item.month ? `Sai em ${monthName(item.month)}, com preço fixo` : "Assinatura com preço fixo"}
          </span>
        </Link>
      ))}
      {admin.data && (
        <div className="ad hr-admin-strip">
          <button type="button" className="hr-link" aria-expanded={open} onClick={() => setOpen(!open)}>
            Admin: pôr em uma coleção
          </button>
          {open && (
            <Suspense fallback={null}>
              <AddToCollection models={[{ slug: model.slug, name: catalogModelDisplayName(model), franchise: model.franchise, coverStorageKey: model.coverStorageKey }]} />
            </Suspense>
          )}
        </div>
      )}
    </>
  );
}
