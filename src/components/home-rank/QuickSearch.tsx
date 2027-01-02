import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import {
  catalogCharacterName,
  catalogModelDisplayName,
} from "@/components/catalog/CatalogTaxonomy";
import {
  homeRankCatalogPath,
  homeRankCharacterPath,
  homeRankModelPath,
  PUBLIC_ROUTES,
} from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { MIN_BROWSE_SEARCH } from "@/services/catalog/public-catalog-gateway";
import { useCatalogUniverses } from "@/hooks/useCatalogUniverses";

const OPEN = "tonart:abrir-busca";
/** O catálogo só aceita buscas de 3 a 80 caracteres. */
const MIN_SEARCH = MIN_BROWSE_SEARCH;
const RESULTS = 8;
const RECENT_KEY = "tonart:buscas:v1";

export const openQuickSearch = () => window.dispatchEvent(new Event(OPEN));

function recentSearches(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((item) => typeof item === "string").slice(0, 5)
      : [];
  } catch {
    return [];
  }
}
function rememberSearch(text: string) {
  try {
    const list = [
      text,
      ...recentSearches().filter((item) => item !== text),
    ].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // Sem armazenamento, as buscas recentes só não aparecem.
  }
}

/** Busca em tela cheia, com resultados enquanto digita. Abre com Ctrl+K ou "/". */
export function QuickSearch() {
  const navigate = useNavigate();
  const { key } = useLocation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(false);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const gateway = useCatalogGateway();

  useEffect(() => {
    const open = () => {
      setActive(true);
      if (!dialog.current?.open) dialog.current?.showModal();
    };
    const shortcut = (event: KeyboardEvent) => {
      const typing =
        event.target instanceof HTMLElement &&
        event.target.closest("input, textarea, select, [contenteditable]");
      if (
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") ||
        (event.key === "/" && !typing)
      ) {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener(OPEN, open);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener(OPEN, open);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  useEffect(() => dialog.current?.close(), [key]);
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(text.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [text]);

  const results = useQuery({
    queryKey: ["quick-search", query],
    queryFn: ({ signal }) =>
      gateway!.browse({ search: query, limit: RESULTS }, signal),
    enabled: active && gateway !== null && query.length >= MIN_SEARCH,
    retry: false,
    staleTime: 60_000,
  });
  const categories = useCatalogUniverses({ enabled: active });
  const typed = text.trim();
  const long = typed.length >= MIN_SEARCH;
  const waiting = long && (typed !== query || results.isFetching);
  const items = long && !waiting ? (results.data?.items ?? []) : [];
  const catalogFor = (value: string) => homeRankCatalogPath({ q: value });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!long) return;
    rememberSearch(typed);
    navigate(catalogFor(typed));
  };
  const recent = active ? recentSearches() : [];

  return (
    <dialog
      ref={dialog}
      className="hr-quick"
      aria-label="Buscar no catálogo"
      onClose={() => setActive(false)}
      onClick={(event) =>
        event.target === event.currentTarget && dialog.current?.close()
      }
    >
      <div>
        <form role="search" onSubmit={submit}>
          <Search size={26} aria-hidden="true" />
          <input
            autoFocus
            type="search"
            maxLength={80}
            aria-label="Personagem ou série"
            placeholder="Personagem ou série"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button
            type="button"
            aria-label="Fechar busca"
            onClick={() => dialog.current?.close()}
          >
            <X size={26} aria-hidden="true" />
          </button>
        </form>
        {long ? (
          <>
            <p role="status">
              {waiting
                ? "Procurando…"
                : results.isError || gateway === null
                  ? "A busca falhou. Tente de novo em instantes."
                  : items.length === 0
                    ? `Nada com “${typed}” no catálogo. Você pode pedir mesmo assim.`
                    : ""}
            </p>
            {items.length > 0 && gateway && (
              <ul className="hr-quick-results">
                {items.map(({ representative: model, modelCount }) => (
                  <li key={model.id}>
                    <Link
                      to={
                        modelCount > 1
                          ? homeRankCharacterPath(model.slug)
                          : homeRankModelPath(model.slug)
                      }
                      onClick={() => rememberSearch(typed)}
                    >
                      <CanonicalCatalogImage
                        src={gateway.mediaUrl(model.coverStorageKey)}
                        alt=""
                        imageClassName="h-full w-full object-cover"
                        fallbackLabel=""
                      />
                      <span>
                        <b>
                          {modelCount > 1
                            ? catalogCharacterName(model)
                            : catalogModelDisplayName(model)}
                        </b>
                        {modelCount > 1
                          ? `${model.franchise}, ${modelCount} versões`
                          : model.franchise}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!waiting && (
              <Link
                className="hr-button"
                to={
                  items.length ? catalogFor(typed) : PUBLIC_ROUTES.homeRankQuote
                }
                onClick={() => rememberSearch(typed)}
              >
                {items.length ? "Ver todos os resultados" : "Pedir esta peça"}
              </Link>
            )}
          </>
        ) : (
          <div className="hr-quick-start">
            {recent.length > 0 && (
              <div>
                <h2>Buscas recentes</h2>
                <div className="hr-chips">
                  {recent.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setText(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <h2>Ou escolha um universo</h2>
              <div className="hr-chips">
                {(categories.data ?? []).slice(0, 9).map((item) => (
                  <Link
                    key={item.id}
                    to={homeRankCatalogPath({ category: item.id })}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
