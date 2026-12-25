import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Search } from "lucide-react";
import {
  editTelegramDraft,
  getTelegramDraft,
  getTelegramDraftImage,
  listTelegramDraftStudios,
  searchTelegramStudioIndex,
  telegramStudioCoverUrl,
  type TelegramDraft,
  type TelegramDraftEdit,
  type TelegramStudioIndexPage,
} from "@/services/catalog/tonart-telegram-drafts";
import {
  canNavigateTelegramIndex,
  resolveTelegramIndexNeighbor,
} from "@/services/catalog/tonart-telegram-navigation";
import { actionClass } from "./tool-classes";
import TelegramPrivateDraftBatchImport from "./TelegramPrivateDraftBatchImport";

const inputClass =
  "min-h-11 w-full rounded-md border border-white/20 bg-white/5 px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-white/75 focus:border-[#ffc81a] focus:ring-1 focus:ring-white/20";
const outlineButton =
  "inline-flex min-h-10 items-center justify-center rounded-md border border-white/20 bg-white/5 px-3 text-sm text-white/75 transition hover:border-[#ffc81a] hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30";
const statusOptions: Array<{
  value: TelegramDraft["reviewStatus"];
  label: string;
}> = [
  { value: "pending", label: "Pendente" },
  { value: "reviewing", label: "Em revisão" },
  { value: "confirmed", label: "Nome confirmado" },
  { value: "rejected", label: "Recusada" },
];
const integer = new Intl.NumberFormat("pt-BR");

function hasChanges(
  selected: TelegramDraft | null,
  form: TelegramDraftEdit | null,
) {
  if (!selected || !form) return false;
  return (
    form.name !== selected.name ||
    form.studio !== selected.studio ||
    form.character !== selected.character ||
    form.variant !== selected.variant ||
    form.reviewStatus !== selected.reviewStatus ||
    form.imageOrder.join(",") !==
      selected.images.map((x) => x.messageId).join(",")
  );
}

export default function TonartTelegramDrafts() {
  const [studios, setStudios] = useState<
    Array<{ studio: string; total: number }>
  >([]);
  const [studio, setStudio] = useState("");
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [onlyProvisional, setOnlyProvisional] = useState(false);
  const [notice, setNotice] = useState("");
  const [offset, setOffset] = useState(0);
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [page, setPage] = useState<TelegramStudioIndexPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<TelegramDraft | null>(null);
  const [form, setForm] = useState<TelegramDraftEdit | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [previews, setPreviews] = useState<
    Array<{ messageId: number; url: string }>
  >([]);
  const [activePhoto, setActivePhoto] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [fullImage, setFullImage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [saved, setSaved] = useState(false);
  const [editorError, setEditorError] = useState("");
  const dirty = useMemo(() => hasChanges(selected, form), [selected, form]);
  const activeMessageId = form?.imageOrder[activePhoto];
  const activePreview = previews.find(
    (x) => x.messageId === activeMessageId,
  )?.url;
  const searchRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  // Preserve explicit button intent when SubmitEvent.submitter is unavailable.
  const advanceRequestedRef = useRef(false);
  const selectedIndex =
    page?.items.findIndex((item) => item.id === selectedId) ?? -1;
  const hasPrevious = canNavigateTelegramIndex(page, selectedId, -1);
  const hasNext = canNavigateTelegramIndex(page, selectedId, 1);

  // Sem a lista de estúdios, a parte protegida não vai abrir nem salvar fichas.
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    let live = true;
    listTelegramDraftStudios()
      .then(({ studios: result }) => {
        if (live) setStudios(result);
      })
      .catch(() => {
        if (!live) return;
        setStudios([]);
        setDenied(true);
      });
    return () => {
      live = false;
    };
  }, []);

  // The existing D1 index handles global search and pagination, not an in-page filter.
  // Skip the initial debounce when the search did not change: resetting offset
  // after a fast 24→25 navigation strands the selected model outside its page.
  useEffect(() => {
    const nextQuery = searchText.trim();
    if (nextQuery === query) return;
    const timer = window.setTimeout(() => {
      setOffset(0);
      setQuery(nextQuery);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchText, query]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    searchTelegramStudioIndex(studio, query, offset, onlyProvisional)
      .then((result) => {
        if (live) setPage(result);
      })
      .catch(() => {
        if (live) {
          setPage(null);
          setError(
            "Não foi possível consultar o índice do catálogo. Nenhuma ficha foi modificada.",
          );
        }
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [studio, query, offset, refresh, onlyProvisional]);

  useEffect(() => {
    let live = true;
    setSelected(null);
    setForm(null);
    setPreviews([]);
    setActivePhoto(0);
    setLightbox(false);
    setEditorError("");
    setSaved(false);
    if (!selectedId) {
      setInspecting(false);
      return;
    }
    setInspecting(true);
    getTelegramDraft(selectedId)
      .then((data) => {
        if (!live) return;
        setSelected(data);
        setForm({
          revision: data.revision,
          name: data.name,
          studio: data.studio,
          character: data.character,
          variant: data.variant,
          reviewStatus: data.reviewStatus,
          imageOrder: data.images.map((x) => x.messageId),
        });
      })
      .catch(() => {
        if (live)
          setEditorError(
            "Não foi possível abrir a ficha privada. A edição não foi iniciada.",
          );
      })
      .finally(() => {
        if (live) setInspecting(false);
      });
    return () => {
      live = false;
    };
  }, [selectedId]);

  // Object URLs are short-lived and belong only to the selected private gallery.
  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    setPreviews([]);
    if (!selected) return;
    // Limit authenticated media requests: large galleries must not create a burst
    // of Supabase admin checks or Worker/R2 requests.
    let cursor = 0;
    const load = async () => {
      while (live && cursor < selected.images.length) {
        const photo = selected.images[cursor++];
        try {
          const url = await getTelegramDraftImage(photo.thumbPath);
          if (live) {
            urls.push(url);
            setPreviews((current) => [
              ...current,
              { messageId: photo.messageId, url },
            ]);
          } else {
            URL.revokeObjectURL(url);
          }
        } catch {
          // One unavailable private image must not hide the rest of the gallery.
        }
      }
    };
    void Promise.all(
      Array.from({ length: Math.min(4, selected.images.length) }, load),
    );
    return () => {
      live = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [selected]);

  useEffect(() => {
    let live = true;
    let url = "";
    setFullImage(null);
    if (!lightbox || !selected || activeMessageId === undefined) return;
    const image = selected.images.find((x) => x.messageId === activeMessageId);
    if (!image) return;
    getTelegramDraftImage(image.displayPath)
      .then((value) => {
        url = value;
        if (live) setFullImage(value);
        else URL.revokeObjectURL(value);
      })
      .catch(() => {
        /* The authorized thumbnail remains available as fallback. */
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [lightbox, selected, activeMessageId]);

  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  useEffect(() => {
    if (!lightbox) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(false);
      if (event.key === "ArrowLeft") setActivePhoto((x) => Math.max(0, x - 1));
      if (event.key === "ArrowRight")
        setActivePhoto((x) =>
          Math.min((form?.imageOrder.length ?? 1) - 1, x + 1),
        );
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [lightbox, form?.imageOrder.length]);

  // On mobile the editor is a full-screen workspace. Prevent background
  // scrolling and restore keyboard focus when the workspace is dismissed.
  useEffect(() => {
    if (!selectedId && !lightbox) return;
    const before = document.body.style.overflow;
    const desktop = window.matchMedia("(min-width: 1280px)");
    const updateLock = () => {
      document.body.style.overflow =
        lightbox || (selectedId && !desktop.matches) ? "hidden" : before;
    };
    updateLock();
    desktop.addEventListener("change", updateLock);
    return () => {
      desktop.removeEventListener("change", updateLock);
      document.body.style.overflow = before;
    };
  }, [selectedId, lightbox]);

  useEffect(() => {
    if (selectedId) {
      editorRef.current?.scrollTo?.({ top: 0, behavior: "auto" });
      if (!window.matchMedia("(min-width: 1280px)").matches) {
        editorRef.current?.focus();
      }
    } else if (previousFocusRef.current?.isConnected) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [selectedId]);

  // Resolve neighbors on the current page first, then ask the same canonical
  // index for the adjacent page. Never skip a model at page 24/25.
  const resolveNeighbor = useCallback(
    async (direction: -1 | 1) => {
      if (!page || !selectedId) return null;
      return resolveTelegramIndexNeighbor(
        page,
        selectedId,
        direction,
        (nextOffset) =>
          searchTelegramStudioIndex(studio, query, nextOffset, onlyProvisional),
      );
    },
    [page, selectedId, studio, query, onlyProvisional],
  );

  const openNeighbor = useCallback(
    (target: {
      id: string;
      newPage: TelegramStudioIndexPage | null;
      newOffset: number;
    }) => {
      if (target.newPage) {
        setPage(target.newPage);
        setOffset(target.newOffset);
      }
      setSelectedId(target.id);
    },
    [],
  );

  const navigate = useCallback(
    async (direction: -1 | 1) => {
      if (saving || navigating || loading || !selectedId || selectedIndex < 0)
        return;
      if (
        dirty &&
        !window.confirm("Existem alterações não salvas. Descartar e continuar?")
      )
        return;
      setNavigating(true);
      setEditorError("");
      try {
        const target = await resolveNeighbor(direction);
        if (target) openNeighbor(target);
      } catch {
        setEditorError(
          "A página seguinte não pôde ser carregada. A ficha atual foi mantida.",
        );
      } finally {
        setNavigating(false);
      }
    },
    [
      saving,
      navigating,
      loading,
      selectedId,
      selectedIndex,
      dirty,
      resolveNeighbor,
      openNeighbor,
    ],
  );

  function toggleProvisional() {
    if (saving || navigating) return;
    if (
      dirty &&
      !window.confirm(
        "Existem alterações não salvas. Descartar e alterar a fila?",
      )
    )
      return;
    setSelectedId(null);
    setOffset(0);
    setOnlyProvisional((value) => !value);
    setNotice("");
  }

  const choose = useCallback(
    (id: string | null) => {
      if (saving || navigating) return;
      if (id === selectedId) return;
      if (
        dirty &&
        !window.confirm("Existem alterações não salvas. Descartar e continuar?")
      )
        return;
      if (id && !selectedId && document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      }
      if (id) setNotice("");
      setSelectedId(id);
    },
    [saving, navigating, selectedId, dirty],
  );

  // J/K traverse the currently visible batch; / focuses the global search.
  // Typing in an input never triggers gallery navigation.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (lightbox || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      const editing =
        target instanceof HTMLElement &&
        !!target.closest("input, textarea, select, [contenteditable='true']");
      if (editing) return;
      if (event.key === "/" && !selectedId) {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "Escape" && selectedId) {
        event.preventDefault();
        choose(null);
      } else if (event.key.toLowerCase() === "j" && hasNext) {
        event.preventDefault();
        void navigate(1);
      } else if (event.key.toLowerCase() === "k" && hasPrevious) {
        event.preventDefault();
        void navigate(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    selectedId,
    hasNext,
    hasPrevious,
    saving,
    dirty,
    lightbox,
    navigating,
    page,
    offset,
    studio,
    query,
    onlyProvisional,
    loading,
    choose,
    navigate,
  ]);

  function movePhoto(index: number, direction: -1 | 1) {
    if (!form || saving) return;
    const target = index + direction;
    if (target < 0 || target >= form.imageOrder.length) return;
    const imageOrder = [...form.imageOrder];
    [imageOrder[index], imageOrder[target]] = [
      imageOrder[target],
      imageOrder[index],
    ];
    setForm({ ...form, imageOrder });
    setActivePhoto(target);
    setSaved(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const clickedAdvance = advanceRequestedRef.current;
    advanceRequestedRef.current = false;
    if (!selected || !form || saving || !dirty) return;
    const submittedBy = (event.nativeEvent as SubmitEvent).submitter;
    const advance =
      (submittedBy instanceof HTMLElement &&
        submittedBy.getAttribute("data-advance") === "true") ||
      clickedAdvance;
    const shouldAdvance = advance && hasNext;
    setSaving(true);
    setSaved(false);
    setEditorError("");
    try {
      const updated = await editTelegramDraft(selected.id, form);
      const persisted = await getTelegramDraft(updated.id);
      if (
        persisted.id !== selected.id ||
        persisted.revision !== form.revision + 1 ||
        persisted.revision !== updated.revision ||
        persisted.name !== form.name.trim() ||
        persisted.studio !== form.studio.trim() ||
        persisted.character !== form.character.trim() ||
        persisted.variant !== form.variant.trim() ||
        persisted.reviewStatus !== form.reviewStatus ||
        persisted.provisionalName !==
          (form.reviewStatus === "confirmed"
            ? false
            : selected.provisionalName) ||
        persisted.groupKey !== selected.groupKey ||
        persisted.originId !== selected.originId ||
        persisted.rightsStatus !== selected.rightsStatus ||
        persisted.published !== false ||
        persisted.imageCount !== selected.imageCount ||
        persisted.images.length !== form.imageOrder.length ||
        persisted.images.some(
          (image, index) => image.messageId !== form.imageOrder[index],
        )
      ) {
        throw new Error("persisted_draft_mismatch");
      }
      setSelected(persisted);
      setForm({
        revision: persisted.revision,
        name: persisted.name,
        studio: persisted.studio,
        character: persisted.character,
        variant: persisted.variant,
        reviewStatus: persisted.reviewStatus,
        imageOrder: persisted.images.map((x) => x.messageId),
      });
      setSaved(true);
      const completedInFilteredQueue =
        onlyProvisional &&
        selected.provisionalName &&
        !persisted.provisionalName;
      if (completedInFilteredQueue) {
        setNavigating(true);
        try {
          // Confirmation removes the model from this filter. Refresh the SAME
          // canonical D1 queue before resolving the next position: at 24/25,
          // the former #25 becomes #24 instead of being skipped.
          let refreshed = await searchTelegramStudioIndex(
            studio,
            query,
            offset,
            true,
          );
          if (
            refreshed.total > 0 &&
            refreshed.items.length === 0 &&
            offset > 0
          ) {
            refreshed = await searchTelegramStudioIndex(
              studio,
              query,
              Math.max(0, offset - (page?.limit ?? 24)),
              true,
            );
          }
          setPage(refreshed);
          setOffset(refreshed.offset);
          if (shouldAdvance) {
            const oldNextId = page?.items[selectedIndex + 1]?.id;
            const target =
              refreshed.items.find((item) => item.id === oldNextId) ??
              refreshed.items[
                Math.min(Math.max(selectedIndex, 0), refreshed.items.length - 1)
              ];
            if (target) {
              setSelectedId(target.id);
              setSaved(false);
            } else {
              setSelectedId(null);
              setNotice(
                "Identidade confirmada; a fila de revisão foi concluída.",
              );
            }
          } else {
            setSelectedId(null);
            setNotice("Identidade confirmada e retirada da fila de revisão.");
          }
        } catch {
          setEditorError(
            "Ficha salva e verificada, mas a fila não pôde ser atualizada. Atualize a pesquisa para continuar.",
          );
          setRefresh((value) => value + 1);
        } finally {
          setNavigating(false);
        }
      } else {
        setRefresh((x) => x + 1);
        if (shouldAdvance) {
          setNavigating(true);
          try {
            const next = await resolveNeighbor(1);
            if (next) {
              openNeighbor(next);
              setSaved(false);
            }
          } catch {
            // Saving already succeeded; retain the saved model and report only
            // that navigation failed. Never suggest the D1 update was lost.
            setEditorError(
              "Ficha salva e verificada, mas a próxima página não carregou. Você pode continuar nesta ficha.",
            );
          } finally {
            setNavigating(false);
          }
        }
      }
    } catch {
      setEditorError(
        "A gravação não pôde ser reconfirmada. Reabra a ficha antes de tentar novamente.",
      );
    } finally {
      setSaving(false);
    }
  }

  const totalPages = page ? Math.max(1, Math.ceil(page.total / page.limit)) : 1;
  const currentPage = page ? Math.floor(offset / page.limit) + 1 : 1;

  return (
    <section
      className="space-y-5 text-white"
      aria-label="Mesa visual de curadoria dos estúdios Telegram"
    >
      <div className="overflow-hidden rounded-xl border border-white/20 bg-white/5">
        <div className="relative overflow-hidden border-b border-white/20 bg-white/5 px-5 py-7 sm:px-8">
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-3xl text-white sm:text-4xl">
                Mesa de curadoria
              </h3>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/75">
                Compare as fotos e corrija a ficha de cada estátua. Salvar
                guarda só o rascunho: nada vai para a loja.
              </p>
            </div>
            <div className="rounded-lg border border-white/20 bg-white/5 px-5 py-4 text-right">
              <p className="text-xs text-white/75">Modelos no acervo</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-white/75">
                {page ? integer.format(page.total) : "—"}
              </p>
              <p className="mt-1 text-xs text-white/75">
                {studio || query ? "Nesta seleção" : "Acervo completo"}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4 px-4 py-5 sm:px-6">
          {denied && (
            <p
              role="alert"
              className="rounded-lg border border-[#ffc81a] p-3 text-sm text-white"
            >
              Dá para ver a lista, mas não abrir nem salvar fichas: o servidor
              do catálogo não reconheceu esta conta de administrador.
            </p>
          )}
          <div className="flex flex-wrap gap-2" aria-label="Estúdios">
            <button
              type="button"
              onClick={() => {
                setStudio("");
                setOffset(0);
              }}
              aria-pressed={!studio}
              className={
                "rounded-full border px-4 py-2 text-xs transition " +
                (!studio
                  ? "border-[#ffc81a] bg-[#ffc81a] text-[#14163b]"
                  : "border-white/20 text-white/75 hover:border-[#ffc81a]")
              }
            >
              Todos os estúdios
            </button>
            {studios.map((item) => (
              <button
                key={item.studio}
                type="button"
                onClick={() => {
                  setStudio(item.studio);
                  setOffset(0);
                }}
                aria-pressed={studio === item.studio}
                className={
                  "rounded-full border px-4 py-2 text-xs transition " +
                  (studio === item.studio
                    ? "border-[#ffc81a] bg-[#ffc81a] text-[#14163b]"
                    : "border-white/20 text-white/75 hover:border-[#ffc81a]")
                }
              >
                {item.studio}{" "}
                <span className="opacity-65">{integer.format(item.total)}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              aria-pressed={onlyProvisional}
              onClick={toggleProvisional}
              className={
                "inline-flex min-h-10 items-center gap-2 rounded-md border px-4 text-xs font-semibold transition " +
                (onlyProvisional
                  ? "border-[#ffc81a] bg-white/15 text-white/75"
                  : "border-white/20 bg-white/5 text-white/75 hover:border-[#ffc81a]")
              }
            >
              <span aria-hidden="true">{onlyProvisional ? "✓" : "○"}</span>
              Só nomes provisórios
            </button>
            <p className="text-xs text-white/75">
              Ao confirmar o nome, a estátua sai desta fila.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <form
              className="flex min-w-0 flex-1 items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                setQuery(searchText.trim());
                setOffset(0);
              }}
            >
              <label htmlFor="tonart-studio-search" className="sr-only">
                Buscar em todos os modelos
              </label>
              <div className="relative min-w-0 flex-1">
                <Search
                  aria-hidden="true"
                  size={18}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5a5f80]"
                />
                <input
                  ref={searchRef}
                  id="tonart-studio-search"
                  className={inputClass + " pl-9 pr-10"}
                  type="search"
                  maxLength={80}
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder="Buscar no acervo inteiro por nome, personagem ou variante"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText("")}
                    aria-label="Limpar pesquisa"
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-[#14163b]"
                  >
                    ×
                  </button>
                )}
              </div>
              <button type="submit" className={outlineButton}>
                Buscar
              </button>
            </form>
            <div
              className="inline-flex items-center self-start rounded-md border border-white/20 bg-white/5 p-1"
              aria-label="Modo de visualização"
            >
              <button
                type="button"
                aria-pressed={layout === "grid"}
                onClick={() => setLayout("grid")}
                className={
                  "min-h-9 rounded px-4 text-xs " +
                  (layout === "grid"
                    ? "bg-[#ffc81a] font-semibold text-[#14163b]"
                    : "text-white/75")
                }
              >
                Grade
              </button>
              <button
                type="button"
                aria-pressed={layout === "list"}
                onClick={() => setLayout("list")}
                className={
                  "min-h-9 rounded px-4 text-xs " +
                  (layout === "list"
                    ? "bg-[#ffc81a] font-semibold text-[#14163b]"
                    : "text-white/75")
                }
              >
                Lista
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/75">
            <p role="status">
              {loading
                ? "Consultando o acervo..."
                : page
                  ? integer.format(page.total) + " estátuas encontradas"
                  : "Lista indisponível"}
              {query ? " para “" + query + "”" : ""}
              {onlyProvisional ? ", aguardando confirmação do nome" : ""}
            </p>
            <span>No teclado: J e K trocam de ficha, / abre a busca</span>
          </div>
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-lg border border-[#4fbf95] bg-[#08795a]/40 px-4 py-3 text-sm text-[#a9ecc9]"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-[#ff8a9d] bg-white/5 p-4 text-sm text-[#ffc4c4]"
        >
          {error}
        </p>
      )}

      <TelegramPrivateDraftBatchImport />

      <div
        className={
          selectedId
            ? "grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(340px,410px)]"
            : "block"
        }
      >
        <div className="min-w-0">
          {loading && !page ? (
            <div
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
              aria-label="Carregando modelos"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <div
                  key={i}
                  className="animate-pulse overflow-hidden rounded-lg border border-white/20 bg-white/5"
                >
                  <div className="aspect-[4/5] bg-white/5" />
                  <div className="space-y-2 p-3">
                    <div className="h-3 w-2/3 rounded bg-white/15" />
                    <div className="h-4 rounded bg-white/15" />
                  </div>
                </div>
              ))}
            </div>
          ) : page && page.items.length === 0 ? (
            <div className="rounded-xl border border-white/20 bg-white/5 px-6 py-20 text-center">
              <p className="text-2xl text-white">
                Nenhuma escultura encontrada
              </p>
              <p className="mt-2 text-sm text-white/75">
                Experimente outro termo ou selecione todos os estúdios.
              </p>
              <button
                type="button"
                className={outlineButton + " mt-5"}
                onClick={() => {
                  setSearchText("");
                  setStudio("");
                }}
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <div
              className={
                layout === "grid"
                  ? "grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4"
                  : "grid min-w-0 gap-3"
              }
            >
              {page?.items.map((item) => {
                const cover = telegramStudioCoverUrl(item.cover);
                const active = selectedId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => choose(item.id)}
                    className={
                      "group flex min-w-0 overflow-hidden rounded-lg border text-left transition duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ffc81a] " +
                      (active
                        ? "border-[#ffc81a] bg-white/5 shadow-[0_0_0_1px_#ffc81a]"
                        : "border-white/20 bg-white/5 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/5") +
                      (layout === "list"
                        ? " items-center gap-4 p-2"
                        : " flex-col justify-start")
                    }
                  >
                    <div
                      className={
                        "relative flex shrink-0 items-center justify-center overflow-hidden bg-white/5 " +
                        (layout === "grid"
                          ? "aspect-[4/5] w-full"
                          : "h-24 w-24 rounded-md sm:h-28 sm:w-28")
                      }
                    >
                      {cover ? (
                        <img
                          src={cover}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.035]"
                        />
                      ) : (
                        <span className="px-3 text-center text-xs text-white/75">
                          Fotografia em preparação
                        </span>
                      )}
                      {layout === "grid" && (
                        <span className="absolute bottom-2 left-2 rounded bg-black/75 px-2 py-1 text-xs text-white">
                          {item.imageCount}{" "}
                          {item.imageCount === 1 ? "foto" : "fotos"}
                        </span>
                      )}
                    </div>
                    <div
                      className={
                        layout === "grid"
                          ? "min-w-0 p-3 sm:p-4"
                          : "min-w-0 flex-1 py-2 pr-2"
                      }
                    >
                      <p className="truncate text-xs font-semibold text-[#ffc81a]">
                        {item.studio}
                      </p>
                      <h4
                        className={
                          "mt-1 font-semibold leading-snug text-white " +
                          (layout === "grid"
                            ? "line-clamp-2 min-h-10 text-sm"
                            : "truncate text-base")
                        }
                      >
                        {item.name}
                      </h4>
                      <p className="mt-1 truncate text-xs text-white/75">
                        {item.variant || item.character || "Modelo do estúdio"}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {item.provisional && (
                          <span className="rounded border border-white/20 px-1.5 py-0.5 text-xs text-[#ffc81a]">
                            Nome provisório
                          </span>
                        )}
                        {layout === "list" && (
                          <span className="text-xs text-white/75">
                            {item.imageCount} fotos
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {page && page.total > 0 && (
            <nav
              aria-label="Paginação dos modelos"
              className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/20 bg-white/5 px-4 py-3"
            >
              <span className="text-xs text-white/75">
                Página {integer.format(currentPage)} de{" "}
                {integer.format(totalPages)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className={outlineButton}
                  disabled={loading || offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - page.limit))}
                >
                  Anterior
                </button>
                <button
                  type="button"
                  className={outlineButton}
                  disabled={loading || offset + page.limit >= page.total}
                  onClick={() => setOffset(offset + page.limit)}
                >
                  Próxima
                </button>
              </div>
            </nav>
          )}
        </div>

        {selectedId && (
          <aside
            ref={editorRef}
            tabIndex={-1}
            role="dialog"
            aria-label="Editor de estatueta Telegram"
            className="fixed inset-0 z-50 overflow-y-auto border-l border-white/20 bg-[#1f2250] shadow-2xl xl:sticky xl:top-4 xl:z-auto xl:max-h-[calc(100vh-2rem)] xl:rounded-xl xl:border xl:border-white/20"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/20 bg-[#1f2250] px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#ffc81a]">
                  Ficha da estátua
                </p>
                <p className="mt-1 truncate text-xs text-white/75">
                  {selected?.studio || "Carregando dados..."}
                </p>
              </div>
              <button
                type="button"
                className={outlineButton}
                onClick={() => choose(null)}
                disabled={saving}
                aria-label="Fechar editor"
              >
                Fechar ×
              </button>
            </div>

            {inspecting ? (
              <div className="space-y-4 p-5" role="status">
                <div className="aspect-square animate-pulse rounded-lg bg-white/5" />
                <p className="text-sm text-white/75">
                  Abrindo a ficha autorizada...
                </p>
              </div>
            ) : !selected || !form ? (
              <div className="p-5">
                <p role="alert" className="text-sm text-[#ffc4c4]">
                  {editorError || "Ficha indisponível."}
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-5 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 rounded-md border border-white/20 bg-white/5 p-2">
                    <button
                      type="button"
                      className={outlineButton}
                      disabled={!hasPrevious || saving || navigating || loading}
                      onClick={() => void navigate(-1)}
                      aria-label="Abrir ficha anterior"
                    >
                      Anterior
                    </button>
                    <span
                      className="text-center text-xs text-white/75"
                      role="status"
                    >
                      {navigating
                        ? "Carregando..."
                        : selectedIndex < 0 || !page
                          ? "Ficha do acervo"
                          : "Ficha " +
                            integer.format(offset + selectedIndex + 1) +
                            " de " +
                            integer.format(page.total) +
                            " nesta seleção"}
                    </span>
                    <button
                      type="button"
                      className={outlineButton}
                      disabled={!hasNext || saving || navigating || loading}
                      onClick={() => void navigate(1)}
                      aria-label="Abrir próxima ficha"
                    >
                      Próxima
                    </button>
                  </div>
                  <div>
                    <h4 className="text-2xl leading-tight text-white">
                      {selected.name}
                    </h4>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="rounded-full border border-white/20 px-2.5 py-1 text-xs text-[#ffc81a]">
                        {statusOptions.find(
                          (x) => x.value === selected.reviewStatus,
                        )?.label || selected.reviewStatus}
                      </span>
                      {selected.provisionalName && (
                        <span className="rounded-full border border-white/20 px-2.5 py-1 text-xs text-white/75">
                          Nome provisório
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-lg border border-white/20 bg-white/5">
                    <button
                      type="button"
                      onClick={() => setLightbox(true)}
                      disabled={!activePreview}
                      className="flex aspect-[5/4] w-full items-center justify-center overflow-hidden bg-white/5 disabled:cursor-default"
                      aria-label="Ampliar fotografia selecionada"
                    >
                      {activePreview ? (
                        <img
                          src={activePreview}
                          alt={
                            "Fotografia " +
                            (activePhoto + 1) +
                            " de " +
                            selected.name
                          }
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-white/75">
                          Carregando foto…
                        </span>
                      )}
                    </button>
                    <div className="flex items-center justify-between gap-2 border-t border-white/20 px-3 py-2 text-xs text-white/75">
                      <span>
                        Foto {activePhoto + 1} de {form.imageOrder.length},
                        toque para ampliar
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActivePhoto(Math.max(0, activePhoto - 1))
                          }
                          disabled={activePhoto === 0}
                          className={outlineButton}
                          aria-label="Foto anterior"
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActivePhoto(
                              Math.min(
                                form.imageOrder.length - 1,
                                activePhoto + 1,
                              ),
                            )
                          }
                          disabled={activePhoto === form.imageOrder.length - 1}
                          className={outlineButton}
                          aria-label="Próxima foto"
                        >
                          ›
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <h5 className="text-sm font-semibold text-white">
                        Organizar galeria
                      </h5>
                      <span className="text-xs text-white/75">
                        A primeira imagem será a capa
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {form.imageOrder.map((messageId, index) => {
                        const thumbnail = previews.find(
                          (x) => x.messageId === messageId,
                        )?.url;
                        return (
                          <div
                            key={messageId}
                            className="overflow-hidden rounded-md border border-white/20 bg-white/5"
                          >
                            <button
                              type="button"
                              onClick={() => setActivePhoto(index)}
                              aria-pressed={activePhoto === index}
                              className={
                                "relative flex aspect-square w-full items-center justify-center border-2 " +
                                (activePhoto === index
                                  ? "border-[#ffc81a]"
                                  : "border-transparent")
                              }
                            >
                              {thumbnail ? (
                                <img
                                  src={thumbnail}
                                  alt={"Fotografia " + (index + 1)}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <span className="text-xs text-white/75">
                                  ...
                                </span>
                              )}
                              {index === 0 && (
                                <span className="absolute left-1 top-1 rounded bg-[#ffc81a] px-1.5 py-0.5 text-[9px] font-bold text-[#14163b]">
                                  CAPA
                                </span>
                              )}
                            </button>
                            <div className="flex items-center justify-center gap-1 border-t border-white/20 p-1">
                              <button
                                type="button"
                                className="min-h-8 min-w-8 rounded border border-white/20 text-sm disabled:opacity-20"
                                disabled={saving || index === 0}
                                onClick={() => movePhoto(index, -1)}
                                aria-label={
                                  "Mover foto " +
                                  (index + 1) +
                                  " para a esquerda"
                                }
                              >
                                ←
                              </button>
                              <button
                                type="button"
                                className="min-h-8 min-w-8 rounded border border-white/20 text-sm disabled:opacity-20"
                                disabled={
                                  saving || index === form.imageOrder.length - 1
                                }
                                onClick={() => movePhoto(index, 1)}
                                aria-label={
                                  "Mover foto " +
                                  (index + 1) +
                                  " para a direita"
                                }
                              >
                                →
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <form
                    id="tonart-editor-form"
                    onSubmit={(event) => void save(event)}
                    onKeyDown={(event) => {
                      if (
                        (event.ctrlKey || event.metaKey) &&
                        event.key === "Enter"
                      ) {
                        event.preventDefault();
                        advanceRequestedRef.current = false;
                        event.currentTarget.requestSubmit();
                      }
                    }}
                    className="space-y-4 border-t border-white/20 pt-5"
                  >
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                      <label className="block space-y-1.5 text-xs text-white/75">
                        Nome da escultura
                        <input
                          disabled={saving}
                          className={inputClass}
                          maxLength={160}
                          required
                          value={form.name}
                          onChange={(event) => {
                            setForm({ ...form, name: event.target.value });
                            setSaved(false);
                          }}
                        />
                      </label>
                      <label className="block space-y-1.5 text-xs text-white/75">
                        Estúdio
                        <input
                          disabled={saving}
                          className={inputClass}
                          maxLength={120}
                          required
                          value={form.studio}
                          onChange={(event) => {
                            setForm({ ...form, studio: event.target.value });
                            setSaved(false);
                          }}
                        />
                      </label>
                      <label className="block space-y-1.5 text-xs text-white/75">
                        Personagem
                        <input
                          disabled={saving}
                          className={inputClass}
                          maxLength={160}
                          value={form.character}
                          onChange={(event) => {
                            setForm({ ...form, character: event.target.value });
                            setSaved(false);
                          }}
                        />
                      </label>
                      <label className="block space-y-1.5 text-xs text-white/75">
                        Variante
                        <input
                          disabled={saving}
                          className={inputClass}
                          maxLength={160}
                          value={form.variant}
                          onChange={(event) => {
                            setForm({ ...form, variant: event.target.value });
                            setSaved(false);
                          }}
                        />
                      </label>
                    </div>
                    <label className="block space-y-1.5 text-xs text-white/75">
                      Estado da revisão
                      <select
                        disabled={saving}
                        className={inputClass}
                        value={form.reviewStatus}
                        onChange={(event) => {
                          setForm({
                            ...form,
                            reviewStatus: event.target
                              .value as TelegramDraft["reviewStatus"],
                          });
                          setSaved(false);
                        }}
                      >
                        {statusOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-center justify-between gap-3 rounded-md bg-white/5 p-3 text-xs text-white/75">
                      <span>
                        Revisão {selected.revision}, {selected.imageCount} fotos
                      </span>
                      <span
                        className={
                          dirty
                            ? "font-semibold text-[#ffc81a]"
                            : "text-white/75"
                        }
                      >
                        {dirty ? "Alterações não salvas" : "Sem alterações"}
                      </span>
                    </div>
                    {editorError && (
                      <p
                        role="alert"
                        className="rounded border border-[#ff8a9d] p-3 text-sm text-[#ffc4c4]"
                      >
                        {editorError}
                      </p>
                    )}
                    {saved && (
                      <p
                        role="status"
                        className="rounded border border-[#4fbf95] p-3 text-sm text-[#a9ecc9]"
                      >
                        Ficha salva.
                      </p>
                    )}
                    <button
                      type="submit"
                      onClick={() => {
                        advanceRequestedRef.current = false;
                      }}
                      className={actionClass + " w-full"}
                      disabled={saving || !dirty}
                    >
                      {saving
                        ? "Salvando e conferindo..."
                        : dirty
                          ? "Salvar alterações"
                          : "Ficha atualizada"}
                    </button>
                    <button
                      type="submit"
                      data-advance="true"
                      onClick={() => {
                        advanceRequestedRef.current = true;
                      }}
                      className={outlineButton + " w-full"}
                      disabled={
                        saving || navigating || loading || !dirty || !hasNext
                      }
                    >
                      Salvar e abrir a próxima
                    </button>
                    <p className="text-center text-xs text-white/75">
                      Ctrl + Enter salva. Nada é publicado sozinho.
                    </p>
                  </form>
                  <div className="border-t border-white/20 pt-3 text-xs leading-relaxed text-white/75">
                    <p>ID estável: {selected.id}</p>
                    <p>Origem Telegram: {selected.groupKey}</p>
                    <p>Direitos comerciais: {selected.rightsStatus}</p>
                  </div>
                </div>
              </>
            )}
          </aside>
        )}
      </div>

      {lightbox && selected && form && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fotografia ampliada"
          className="fixed inset-0 z-[80] flex flex-col bg-[#14163b] p-3 sm:p-7"
        >
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#ffc81a]">{selected.studio}</p>
              <p className="mt-1 text-sm text-white">
                {selected.name}, foto {activePhoto + 1} de{" "}
                {form.imageOrder.length}
              </p>
            </div>
            <button
              type="button"
              className={outlineButton}
              onClick={() => setLightbox(false)}
            >
              Fechar ×
            </button>
          </div>
          <div className="mx-auto mt-5 flex min-h-0 w-full max-w-6xl flex-1 items-center justify-center">
            {fullImage || activePreview ? (
              <img
                src={fullImage || activePreview}
                alt={"Fotografia ampliada de " + selected.name}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <p className="text-sm text-white/75">Carregando imagem...</p>
            )}
          </div>
          <div className="mx-auto mt-4 flex w-full max-w-6xl items-center justify-between">
            <button
              type="button"
              className={outlineButton}
              disabled={activePhoto === 0}
              onClick={() => setActivePhoto(Math.max(0, activePhoto - 1))}
            >
              Anterior
            </button>
            <span className="text-xs text-white/75">
              Use as setas do teclado para navegar
            </span>
            <button
              type="button"
              className={outlineButton}
              disabled={activePhoto === form.imageOrder.length - 1}
              onClick={() =>
                setActivePhoto(
                  Math.min(form.imageOrder.length - 1, activePhoto + 1),
                )
              }
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
