import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  LockOpen,
  Plus,
  Trash2,
} from "lucide-react";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import {
  homeRankAdminCollectionPath,
  homeRankCollectionPath,
} from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCollectionPlans } from "@/hooks/useCollectionPlans";
import { useDeskAction } from "@/hooks/useDesk";
import { useDeskCollections } from "@/hooks/useDeskCollections";
import {
  collectionProblem,
  deleteCollection,
  newCollection,
  newItem,
  placeModels,
  saveCollection,
  type DeskCollection,
} from "@/services/admin/desk/collections-desk-service";
import {
  addMonths,
  isMonth,
  MAX_ITEMS,
  monthLong,
  monthOf,
  monthShort,
  spreadMonths,
  type CollectionItem,
  type CollectionState,
  type Month,
} from "@/services/collections/collection-calendar";
import { RANK_ORDER, type RankLetter } from "@/services/collector/rank-points";
import { LoadError, Picture } from "../account/parts";
import { formatMoney, pieceLabel } from "../ranks";
import { ModelPicker } from "./ModelPicker";
import { count, Fail } from "./parts";
import { adminPath } from "./sections";

const STATES: Array<[CollectionState, string, string]> = [
  ["draft", "Rascunho", "Só você vê."],
  ["soon", "Em breve", "Aparece no site e o cliente pede aviso."],
  ["open", "Aberta", "Recebe assinaturas e avisa quem pediu."],
  ["closed", "Encerrada", "Sai da home; os assinantes continuam."],
];
const NEXT_MONTHS = 36;
const REVEAL = "Aparece no primeiro dia do mês dele";

function monthOptions(current: Month | null): Month[] {
  const start = addMonths(monthOf(new Date()), -12);
  const list = Array.from({ length: NEXT_MONTHS + 12 }, (_, index) =>
    addMonths(start, index),
  );
  return current && !list.includes(current) ? [current, ...list] : list;
}
function MonthSelect({
  value,
  onChange,
  label,
  empty,
}: {
  value: Month | null;
  onChange: (month: Month | null) => void;
  label: string;
  empty?: string;
}) {
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value || null)}
    >
      {(empty || value === null) && (
        <option value="">{empty ?? "Escolha o mês"}</option>
      )}
      {monthOptions(value).map((month) => (
        <option key={month} value={month}>
          {monthLong(month)}
        </option>
      ))}
    </select>
  );
}

function Slot({
  item,
  index,
  last,
  image,
  active,
  onChoose,
  onMove,
  onDrop,
  onChange,
  onRemove,
}: {
  item: CollectionItem;
  index: number;
  last: boolean;
  image: string | null;
  active: boolean;
  onChoose: () => void;
  onMove: (to: number) => void;
  onDrop: (from: number) => void;
  onChange: (patch: Partial<CollectionItem>) => void;
  onRemove: () => void;
}) {
  const [over, setOver] = useState(false);
  const name = item.label ?? item.name;
  const when = item.month ? monthShort(item.month) : `Peça ${index + 1}`;
  return (
    <li
      data-active={active}
      data-over={over}
      draggable={Boolean(name)}
      onDragStart={(event) =>
        event.dataTransfer.setData("text/plain", String(index))
      }
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const from = Number(event.dataTransfer.getData("text/plain"));
        if (Number.isInteger(from) && from !== index) onDrop(from);
      }}
    >
      <MonthSelect
        label={`Mês da peça ${index + 1}`}
        value={item.month}
        empty="Mês a definir"
        onChange={(month) => onChange({ month })}
      />
      <button
        type="button"
        className="ad-slot-art"
        aria-pressed={active}
        onClick={onChoose}
      >
        {name ? (
          <Picture src={image} name={name} />
        ) : (
          <span className="ad-slot-empty">
            <Plus size={28} aria-hidden="true" />
            Escolher
          </span>
        )}
        {item.secret && (
          <i>
            <Lock size={18} aria-hidden="true" />
            <span className="sr-only">Em segredo</span>
          </i>
        )}
        <span className="sr-only">
          {name ? `Trocar ${name}, ${when}` : `Escolher personagem de ${when}`}
        </span>
      </button>
      <strong>{name ?? "Sem personagem"}</strong>
      <div className="ad-slot-tools">
        <button
          type="button"
          disabled={index === 0}
          aria-label={`Trazer ${name ?? "espaço"} para antes`}
          onClick={() => onMove(index - 1)}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-pressed={item.secret}
          title={REVEAL}
          aria-label={item.secret ? "Revelar" : "Manter em segredo"}
          onClick={() => onChange({ secret: !item.secret })}
        >
          {item.secret ? (
            <Lock size={18} aria-hidden="true" />
          ) : (
            <LockOpen size={18} aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          aria-label={name ? `Tirar ${name}` : "Apagar este espaço"}
          onClick={onRemove}
        >
          <Trash2 size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={last}
          aria-label={`Levar ${name ?? "espaço"} para depois`}
          onClick={() => onMove(index + 1)}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

const CONTENT = [
  "id",
  "modelSlug",
  "label",
  "name",
  "franchise",
  "coverStorageKey",
  "secret",
] as const;
/** Troca os personagens de lugar; os meses ficam onde estão. */
function swap(
  items: CollectionItem[],
  from: number,
  to: number,
): CollectionItem[] {
  const next = [...items];
  const [a, b] = [items[from], items[to]];
  const content = (item: CollectionItem) =>
    Object.fromEntries(CONTENT.map((key) => [key, item[key]]));
  next[from] = { ...a, ...content(b) };
  next[to] = { ...b, ...content(a) };
  return next;
}

function Editor({
  initial,
  incoming,
}: {
  initial: DeskCollection;
  incoming: string[];
}) {
  const navigate = useNavigate();
  const gateway = useCatalogGateway();
  const { refresh } = useDeskCollections();
  const plans = useCollectionPlans();
  const { busy, error, run } = useDeskAction();
  const [draft, setDraft] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [step, setStep] = useState(1);
  const [active, setActive] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const isNew = draft.id === "nova";

  const change = (patch: Partial<DeskCollection>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setDirty(true);
    setSaved(false);
  };
  const changeItem = (index: number, patch: Partial<CollectionItem>) =>
    change({
      items: draft.items.map((item, at) =>
        at === index ? { ...item, ...patch } : item,
      ),
    });

  // Modelos marcados no catálogo chegam pelo endereço.
  const models = useQuery({
    queryKey: ["desk-incoming", incoming.join(",")],
    queryFn: () => Promise.all(incoming.map((slug) => gateway!.getModel(slug))),
    enabled: gateway !== null && incoming.length > 0,
    retry: false,
  });
  const placed = useRef(false);
  useEffect(() => {
    if (!models.data || placed.current) return;
    placed.current = true;
    const list = models.data.map((model) => ({
      slug: model.slug,
      name: catalogModelDisplayName(model),
      franchise: model.franchise,
      coverStorageKey: model.coverStorageKey,
    }));
    setDraft((current) => placeModels(current, list, MAX_ITEMS).collection);
    setDirty(true);
  }, [models.data]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const spread = (launch: Month | null, every: number) => {
    setStep(every);
    if (!launch) return change({ launchMonth: null });
    const months = spreadMonths(launch, draft.items.length, every);
    change({
      launchMonth: launch,
      items: draft.items.map((item, index) => ({
        ...item,
        month: months[index],
      })),
    });
  };
  const resize = (size: number) => {
    const items = draft.items.slice(0, size);
    while (items.length < size) {
      const last = items.at(-1)?.month ?? null;
      items.push(
        newItem(
          items.length + 1,
          last ? addMonths(last, step) : draft.launchMonth,
        ),
      );
    }
    change({ items });
  };
  const choose = (index: number) => {
    setActive(index);
    // Espera o seletor existir antes de rolar até ele.
    requestAnimationFrame(() =>
      picker.current?.scrollIntoView({ block: "start", behavior: "smooth" }),
    );
  };
  const remove = (index: number) => {
    const item = draft.items[index];
    if (item.modelSlug || item.label)
      changeItem(index, {
        modelSlug: null,
        label: null,
        name: null,
        franchise: null,
        coverStorageKey: null,
        secret: false,
      });
    else change({ items: draft.items.filter((_, at) => at !== index) });
  };
  const save = () =>
    void run(async () => {
      const id = await saveCollection(draft);
      setDirty(false);
      setSaved(true);
      await refresh();
      if (isNew) navigate(homeRankAdminCollectionPath(id), { replace: true });
    });

  const known = draft.items.filter(
    (item) => item.modelSlug || item.label,
  ).length;
  const smallestSize = Math.max(
    1,
    draft.items.reduce(
      (size, item, index) => (item.modelSlug || item.label ? index + 1 : size),
      0,
    ),
  );
  const problem = collectionProblem(draft);
  const generalPlans = plans.data?.plans ?? [];
  const own = draft.prices !== null;
  const priceRows = [...new Set([1, 3, 6, draft.items.length])]
    .filter((pieces) => pieces <= draft.items.length)
    .sort((a, b) => a - b);
  const hints = [
    ...new Set(draft.items.flatMap((item) => item.franchise ?? [])),
  ].slice(0, 4);
  const activeItem = active === null ? undefined : draft.items[active];

  return (
    <div className="ad-editor" data-rank={draft.accent}>
      <div>
        <header className="ad-editor-top">
          <h1 className="sr-only">{draft.name || "Nova coleção"}</h1>
          <label>
            <span className="sr-only">Nome da coleção</span>
            <input
              className="ad-name"
              maxLength={80}
              placeholder="Nome da coleção"
              value={draft.name}
              onChange={(event) => change({ name: event.target.value })}
            />
          </label>
          <label>
            <span className="sr-only">Frase da coleção</span>
            <input
              maxLength={240}
              placeholder="Uma frase sobre o tema, para o cliente"
              value={draft.description ?? ""}
              onChange={(event) =>
                change({ description: event.target.value || null })
              }
            />
          </label>
        </header>

        <section aria-labelledby="ad-when">
          <h2 id="ad-when">Calendário</h2>
          <div className="ad-when">
            <label>
              Lançamento
              <MonthSelect
                label="Mês de lançamento"
                value={draft.launchMonth}
                onChange={(month) => spread(month, step)}
              />
            </label>
            <label>
              Ritmo
              <select
                value={step}
                onChange={(event) =>
                  spread(draft.launchMonth, Number(event.target.value))
                }
              >
                <option value={1}>Um por mês</option>
                <option value={2}>Um a cada dois meses</option>
              </select>
            </label>
            <label>
              Tamanho
              <select
                value={draft.items.length}
                onChange={(event) => resize(Number(event.target.value))}
              >
                {Array.from({ length: MAX_ITEMS }, (_, index) => index + 1).map(
                  (size) => (
                    <option
                      key={size}
                      value={size}
                      disabled={size < smallestSize}
                    >
                      {pieceLabel(size)}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          <p className="hr-note">
            {known} de {pieceLabel(draft.items.length)} com personagem. Arraste
            para trocar de mês. O cadeado esconde o personagem até o primeiro
            dia do mês dele.
          </p>
          <ol className="ad-slots">
            {draft.items.map((item, index) => (
              <Slot
                key={index}
                item={item}
                index={index}
                last={index === draft.items.length - 1}
                image={gateway?.mediaUrl(item.coverStorageKey) ?? null}
                active={active === index}
                onChoose={() => choose(index)}
                onMove={(to) => change({ items: swap(draft.items, index, to) })}
                onDrop={(from) =>
                  change({ items: swap(draft.items, from, index) })
                }
                onChange={(patch) => changeItem(index, patch)}
                onRemove={() => remove(index)}
              />
            ))}
          </ol>
        </section>

        {activeItem && active !== null && (
          <section
            className="hr-panel ad-choose"
            ref={picker}
            aria-labelledby="ad-choose"
          >
            <header>
              <h2 id="ad-choose">
                Quem sai{" "}
                {activeItem.month
                  ? `em ${monthLong(activeItem.month)}`
                  : `na peça ${active + 1}`}
                ?
              </h2>
              <button
                type="button"
                className="hr-link"
                onClick={() => setActive(null)}
              >
                Fechar
              </button>
            </header>
            <label>
              Nome mostrado (opcional)
              <input
                maxLength={120}
                placeholder={
                  activeItem.name ??
                  "Use para um personagem que ainda não está no catálogo"
                }
                value={activeItem.label ?? ""}
                onChange={(event) =>
                  changeItem(active, { label: event.target.value || null })
                }
              />
            </label>
            <ModelPicker
              used={
                new Set(draft.items.flatMap((item) => item.modelSlug ?? []))
              }
              hints={hints}
              onPick={(model) => {
                changeItem(active, {
                  modelSlug: model.slug,
                  name: catalogModelDisplayName(model),
                  franchise: model.franchise,
                  coverStorageKey: model.coverStorageKey,
                });
                // Segue para o próximo mês vazio: montar a coleção é um toque por peça.
                const next = draft.items.findIndex(
                  (item, index) =>
                    index !== active && !item.modelSlug && !item.label,
                );
                setActive(next >= 0 ? next : null);
              }}
            />
          </section>
        )}
      </div>

      <aside>
        <section className="hr-panel">
          <h2>No site</h2>
          <div
            className="ad-states"
            role="radiogroup"
            aria-label="Situação da coleção"
          >
            {STATES.map(([state, label, text]) => (
              <button
                key={state}
                type="button"
                role="radio"
                aria-checked={draft.state === state}
                onClick={() => change({ state })}
              >
                <strong>{label}</strong>
                <span>{text}</span>
              </button>
            ))}
          </div>
          {problem && dirty && <p className="ad-locked">{problem}</p>}
          <Fail text={error} />
          {saved && !dirty && (
            <p className="hr-ok" role="status">
              Coleção salva.
            </p>
          )}
          <button
            type="button"
            className="hr-button"
            disabled={busy || problem !== null || (!dirty && !isNew)}
            onClick={save}
          >
            {busy
              ? "Salvando…"
              : dirty || isNew
                ? "Salvar coleção"
                : "Tudo salvo"}
          </button>
          {!isNew && draft.state !== "draft" && !dirty && (
            <Link className="hr-link" to={homeRankCollectionPath(draft.slug)}>
              <Eye size={18} aria-hidden="true" /> Ver como cliente
            </Link>
          )}
          {!isNew && (
            <p className="hr-note">
              {count(draft.subscribers, "assinante", "assinantes")},{" "}
              {count(
                draft.interested,
                "pessoa quer aviso",
                "pessoas querem aviso",
              )}
              .
            </p>
          )}
        </section>
        <section className="hr-panel">
          <h2>Regras</h2>
          <div className="ad-two">
            <label>
              Escala
              <input
                maxLength={20}
                value={draft.scale ?? ""}
                onChange={(event) =>
                  change({ scale: event.target.value || null })
                }
              />
            </label>
            <label>
              Dia limite
              <input
                type="number"
                min="1"
                max="28"
                value={draft.cutoffDay}
                onChange={(event) =>
                  change({ cutoffDay: Number(event.target.value) })
                }
              />
            </label>
          </div>
          <p className="hr-note">
            Quem assina até o dia {draft.cutoffDay} recebe a peça do mês
            seguinte.
          </p>
          <label>
            Limite de assinantes
            <input
              type="number"
              min="1"
              placeholder="Sem limite"
              value={draft.subscriberLimit ?? ""}
              onChange={(event) =>
                change({
                  subscriberLimit: event.target.value
                    ? Number(event.target.value)
                    : null,
                })
              }
            />
          </label>
          <fieldset className="ad-accents">
            <legend>Cor no site</legend>
            {[...RANK_ORDER].reverse().map((letter: RankLetter) => (
              <button
                key={letter}
                type="button"
                data-rank={letter}
                aria-pressed={draft.accent === letter}
                aria-label={`Cor do rank ${letter}`}
                onClick={() => change({ accent: letter })}
              />
            ))}
          </fieldset>
        </section>
        <section className="hr-panel">
          <h2>Preços no Pix</h2>
          <label className="hr-check">
            <input
              type="checkbox"
              checked={!own}
              onChange={(event) =>
                change({
                  prices: event.target.checked
                    ? null
                    : Object.fromEntries(
                        generalPlans
                          .filter((plan) => plan.pieces <= draft.items.length)
                          .map((plan) => [String(plan.pieces), plan.price]),
                      ),
                })
              }
            />
            <span>
              <b>Usar a tabela geral</b>A mesma de todas as coleções
            </span>
          </label>
          {own ? (
            <>
              {priceRows.map((pieces) => (
                <label key={pieces}>
                  {pieces === 1
                    ? "Qualquer peça avulsa (R$)"
                    : pieces === draft.items.length
                      ? `Completa, ${pieceLabel(pieces)} (R$)`
                      : `${pieceLabel(pieces)} (R$)`}
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="Não vender"
                    value={draft.prices?.[pieces] ?? ""}
                    onChange={(event) => {
                      const prices = { ...draft.prices };
                      if (event.target.value === "") delete prices[pieces];
                      else prices[pieces] = Number(event.target.value);
                      change({ prices });
                    }}
                  />
                </label>
              ))}
              <p className="hr-note">Campo vazio não aparece à venda.</p>
            </>
          ) : (
            <dl className="hr-summary">
              {generalPlans
                .filter((plan) => plan.pieces <= draft.items.length)
                .map((plan) => (
                  <div key={plan.pieces}>
                    <dt>
                      {plan.pieces === 1
                        ? "Qualquer peça avulsa"
                        : pieceLabel(plan.pieces)}
                    </dt>
                    <dd>{formatMoney(plan.price)}</dd>
                  </div>
                ))}
            </dl>
          )}
        </section>
        {!isNew &&
          initial.state === "draft" &&
          (asking ? (
            <div className="hr-panel" role="group" aria-label="Apagar coleção">
              <p>Apagar o rascunho {draft.name}? Não dá para recuperar.</p>
              <div className="hr-actions">
                <button
                  type="button"
                  className="hr-button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await deleteCollection(draft.id);
                      setDirty(false);
                      await refresh();
                      navigate(adminPath("colecoes"));
                    })
                  }
                >
                  Apagar
                </button>
                <button
                  type="button"
                  className="hr-link"
                  onClick={() => setAsking(false)}
                >
                  Manter
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="hr-link"
              onClick={() => setAsking(true)}
            >
              Apagar rascunho
            </button>
          ))}
      </aside>
    </div>
  );
}

export function CollectionEditor({ id }: { id: string }) {
  const [params] = useSearchParams();
  const { query, list, missing } = useDeskCollections();
  const month = params.get("mes") ?? "";
  const [fresh] = useState(() =>
    newCollection(isMonth(month) ? month : addMonths(monthOf(new Date()), 2)),
  );
  const incoming = (params.get("modelos") ?? "")
    .split(",")
    .filter((slug) => /^[a-z0-9][a-z0-9-]*$/.test(slug))
    .slice(0, MAX_ITEMS);
  const back = (
    <Link className="hr-link ad-start" to={adminPath("colecoes")}>
      Voltar às coleções
    </Link>
  );
  if (query.isError)
    return <LoadError what="A coleção" retry={() => void query.refetch()} />;
  if (query.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando coleção"
      />
    );
  const collection =
    id === "nova" ? fresh : list.find((item) => item.id === id);
  if (missing || !collection) {
    return (
      <>
        {back}
        <p className="ad-locked">
          {missing
            ? "As coleções dependem da atualização do banco, que está pronta mas ainda não foi aplicada."
            : "Essa coleção não existe mais."}
        </p>
      </>
    );
  }
  return (
    <>
      {back}
      <Editor
        key={collection.id + collection.items.map((item) => item.id).join()}
        initial={collection}
        incoming={id === "nova" ? incoming : []}
      />
    </>
  );
}
