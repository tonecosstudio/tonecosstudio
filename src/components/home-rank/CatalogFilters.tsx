import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Search } from "lucide-react";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { catalogTagKey } from "@/components/catalog/CatalogTaxonomy";
import { seriesMatches } from "@/components/home-rank/series-search";
import { homeRankCatalogPath } from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import {
  PIECE_TYPES,
  type PieceType,
  type PieceTypeCounts,
} from "@/services/catalog/public-catalog-gateway";

const number = new Intl.NumberFormat("pt-BR");
const ALL_SERIES = 1500;
/** Quantas séries a lista mostra antes de a pessoa digitar. */
const FIRST_SERIES = 40;
const RAIL = 8;
const NO_SERIES = "originais-do-studio";

/** Todas as séries do universo escolhido (ou do catálogo), da maior para a menor. */
export function useSeries(category: string) {
  const gateway = useCatalogGateway();
  return useQuery({
    queryKey: ["home-rank-series", category],
    queryFn: async ({ signal }) =>
      (
        await gateway!.listFranchises(
          { category: category || undefined, limit: ALL_SERIES },
          signal,
        )
      ).items,
    enabled: gateway !== null,
    retry: 1,
    staleTime: 15 * 60_000,
  });
}
export type Series = NonNullable<ReturnType<typeof useSeries>["data"]>[number];

/** Nas faixas que rolam de lado, o item escolhido não pode ficar escondido. */
export function useChosenInView<T extends HTMLElement>(value: string) {
  const row = useRef<T>(null);
  useEffect(() => {
    const strip = row.current;
    const chosen = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!strip || !chosen) return;
    strip.scrollLeft =
      chosen.offsetLeft - (strip.clientWidth - chosen.offsetWidth) / 2;
  }, [value]);
  return row;
}

/** Formato da peça. Só aparece quando há mais de um para escolher. */
export function TypeFilter({
  types,
  value,
  onChange,
}: {
  types: PieceTypeCounts;
  value: PieceType | "";
  onChange: (type: PieceType | "") => void;
}) {
  const available = (Object.keys(PIECE_TYPES) as PieceType[]).filter(
    (type) => (types[type] ?? 0) > 0 || type === value,
  );
  const row = useChosenInView<HTMLDivElement>(`${value}/${available.length}`);
  if (available.length < 2 && !value) return null;
  return (
    <div ref={row} className="hr-types" role="group" aria-label="Formato">
      <button
        type="button"
        aria-pressed={value === ""}
        onClick={() => onChange("")}
      >
        Todos os formatos
      </button>
      {available.map((type) => (
        <button
          key={type}
          type="button"
          aria-pressed={type === value}
          onClick={() => onChange(type)}
        >
          {PIECE_TYPES[type]} <span>{number.format(types[type] ?? 0)}</span>
        </button>
      ))}
    </div>
  );
}

/** Lista de séries com busca: são centenas, um seletor comum não dá conta. */
export function SeriesPicker({
  series,
  value,
  label,
  onChange,
}: {
  series: readonly Series[];
  value: string;
  label?: string;
  onChange: (series: Series | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const key = catalogTagKey(text);
  const found = useMemo(
    () =>
      key ? series.filter((item) => seriesMatches(item.label, key)) : series,
    [series, key],
  );
  const shown = found.slice(0, FIRST_SERIES);
  const pick = (item: Series | null) => {
    setOpen(false);
    setText("");
    onChange(item);
    trigger.current?.focus();
  };
  return (
    <div className="hr-series" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="hr-series-open"
        aria-expanded={open}
        aria-controls="hr-series-list"
        data-on={value !== ""}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{value ? (label ?? "Série escolhida") : "Escolher série"}</span>
        <ChevronDown size={20} aria-hidden="true" />
      </button>
      {open && (
        <div id="hr-series-list" className="hr-series-list">
          <label>
            <Search size={20} aria-hidden="true" />
            <input
              autoFocus
              type="search"
              aria-label="Procurar série"
              placeholder={`Procurar entre ${number.format(series.length)} séries`}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && key && found.length > 0) {
                  event.preventDefault();
                  pick(found[0]);
                }
              }}
            />
          </label>
          <ul>
            {value && (
              <li>
                <button type="button" onClick={() => pick(null)}>
                  Todas as séries
                </button>
              </li>
            )}
            {shown.map((item) => (
              <li key={`${item.category}/${item.id}`}>
                <button
                  type="button"
                  aria-current={item.id === value || undefined}
                  onClick={() => pick(item)}
                >
                  <b>{item.label}</b>
                  <span>{number.format(item.count)}</span>
                </button>
              </li>
            ))}
          </ul>
          {found.length === 0 ? (
            <p>Nenhuma série com “{text.trim()}”.</p>
          ) : (
            found.length > shown.length && (
              <p>
                Mais {number.format(found.length - shown.length)} séries.
                Escreva o nome para achar.
              </p>
            )
          )}
        </div>
      )}
    </div>
  );
}

/** As séries com mais peças, com a capa de cada uma. */
export function SeriesRail({ series }: { series: readonly Series[] }) {
  const gateway = useCatalogGateway();
  const items = series
    .filter(
      (item) =>
        item.coverStorageKey &&
        item.count > 1 &&
        // "Criações originais" junta o que não tem série: não é uma.
        item.id !== NO_SERIES,
    )
    .slice(0, RAIL);
  if (items.length < 4) return null;
  return (
    <nav className="hr-series-rail" aria-label="Séries com mais peças">
      <ul tabIndex={0}>
        {items.map((item) => (
          <li key={`${item.category}/${item.id}`}>
            <Link
              to={homeRankCatalogPath({
                category: item.category,
                franchise: item.id,
              })}
            >
              <CanonicalCatalogImage
                src={gateway?.mediaUrl(item.coverStorageKey ?? null) ?? null}
                alt=""
                loading="lazy"
                imageClassName="h-full w-full object-cover"
                fallbackLabel=""
              />
              <b>{item.label}</b>
              <span>{number.format(item.count)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
