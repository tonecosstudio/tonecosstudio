import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeskAction } from "@/hooks/useDesk";
import { deskErrorText } from "@/hooks/desk-error-text";
import {
  loadShelves,
  saveCategory,
  saveStudio,
  SHELVES,
  STUDIO_STYLES,
  syncStudios,
  type Shelf,
  type StudioStyle,
} from "@/services/admin/desk/shelf-desk-service";
import { count, Empty, Fail } from "./parts";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** O que entra na loja e em que ordem, por categoria e por estúdio. */
export function ShelfDesk() {
  const queryClient = useQueryClient();
  const shelves = useQuery({
    queryKey: ["desk-shelves"],
    queryFn: loadShelves,
  });
  const { busy, error, run } = useDeskAction();
  const [search, setSearch] = useState("");
  const [synced, setSynced] = useState("");

  const apply = (change: () => Promise<unknown>) =>
    void run(async () => {
      setSynced("");
      await change();
      // A loja mudou: contagens e listas guardadas deixam de valer.
      await queryClient.invalidateQueries();
    });

  if (shelves.isPending) return <div className="ac-skeleton" />;
  if (shelves.isError)
    return (
      <p className="ac-fail" role="alert">
        {deskErrorText(shelves.error)}
      </p>
    );
  const { studios, categories } = shelves.data;
  const found = studios.filter((studio) =>
    plain(studio.name).includes(plain(search.trim())),
  );
  return (
    <div className="ad-shelves">
      <p className="hr-note">
        Os nomes dos estúdios aparecem só aqui. Nada é apagado: o que sai da
        loja volta quando você mudar de novo.
      </p>
      <Fail text={error} />
      {busy && <p role="status">Aplicando na loja…</p>}

      <h2>Categorias</h2>
      <ul className="ad-controls">
        {categories.map((category) => (
          <li key={category.slug}>
            <div>
              <strong>{category.name}</strong>
              <span>{count(category.pieces, "peça", "peças")}</span>
            </div>
            <label className="ad-switch">
              <input
                type="checkbox"
                checked={category.in_store}
                disabled={busy}
                onChange={(event) => {
                  const inStore = event.target.checked;
                  apply(() => saveCategory(category.slug, inStore));
                }}
              />
              Na loja
              <span className="sr-only">: {category.name}</span>
            </label>
          </li>
        ))}
      </ul>

      <h2>Estúdios</h2>
      <div className="ad-tools">
        <label className="ad-search">
          <span className="sr-only">Buscar estúdio</span>
          <input
            type="search"
            placeholder="Nome do estúdio"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="hr-link"
          disabled={busy}
          onClick={() =>
            apply(async () => {
              const total = await syncStudios();
              setSynced(
                total === 0
                  ? "Nenhuma peça nova."
                  : count(total, "peça nova ligada", "peças novas ligadas"),
              );
            })
          }
        >
          Procurar peças novas
        </button>
        <p role="status">
          {synced || count(found.length, "estúdio", "estúdios")}
        </p>
      </div>
      {found.length === 0 && <Empty>Nenhum estúdio com esse nome.</Empty>}
      <ul className="ad-controls">
        {found.map((studio) => (
          <li key={studio.key}>
            <div>
              <strong>{studio.name}</strong>
              <span>{count(studio.pieces, "peça", "peças")}</span>
            </div>
            <select
              aria-label={`Lugar na loja de ${studio.name}`}
              value={studio.shelf}
              disabled={busy}
              onChange={(event) => {
                const shelf = event.target.value as Shelf;
                apply(() => saveStudio({ ...studio, shelf }));
              }}
            >
              {Object.entries(SHELVES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label={`Tipo de peça de ${studio.name}`}
              value={studio.style}
              disabled={busy}
              onChange={(event) => {
                const style = event.target.value as StudioStyle;
                apply(() => saveStudio({ ...studio, style }));
              }}
            >
              {Object.entries(STUDIO_STYLES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </div>
  );
}
