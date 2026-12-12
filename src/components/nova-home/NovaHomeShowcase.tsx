import { useEffect, useMemo, useRef, useState } from "react";
import {
  getLocalFallbackShowcase,
  type ShowcaseUniverse,
} from "@/services/commercial/tonart-commercial-fallback";
import { calculateDepositForPrice } from "@/services/pricing/pricing-settings-service";
import { usePricingSettings } from "@/hooks/usePricingSettings";
import { resolveNovaHomePricing } from "./novaHomePricing";
import type { useArcadeSounds } from "./useArcadeSounds";
import { Gold, NovaHomeSectionTitle } from "./NovaHomeSectionTitle";

const DIRECT_URL = "https://ig.me/m/tonecosstudios";

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

/**
 * Vitrine Arcade — seleção de personagem da Nova Home, fiel ao concept.
 *
 * Os 8 modelos, preços sem frete e universos vêm do manifesto comercial
 * local (SSOT do direct); as descrições, os atributos e os retratos
 * pixel art (16×16, desenhados em canvas) vêm do concept. Os atributos
 * PODER / DEFESA / AGILIDADE / ESPECIAL são ilustrativos, só para a
 * brincadeira de fliperama — não descrevem a peça real. A entrada Pix é
 * calculada com as faixas escalonadas do serviço de preços (banco
 * primeiro, fallback local). No celular o destaque fica em cima e a
 * grade tem 3–4 colunas; no desktop a grade fica à esquerda e o
 * personagem grande à direita.
 */

type PixelArt = { pal: Record<string, string>; rows: string[] };

const MAPS: Record<string, PixelArt> = {
  wolverine: {
    pal: {
      Y: "#f7c948",
      K: "#15151d",
      W: "#ffffff",
      S: "#e8b08a",
      B: "#2456c8",
      D: "#173a8f",
    },
    rows: [
      "................",
      ".KKK........KKK.",
      ".KYYY......YYYK.",
      "..YYYY....YYYY..",
      "..YYYYYYYYYYYY..",
      "..YWWYYYYYYWWY..",
      "..YYYYYYYYYYYY..",
      "...SSSSSSSSSS...",
      "...SSSSSSSSSS...",
      "....SSSSSSSS....",
      "..BBBBBBBBBBBB..",
      ".BBBBBBBBBBBBBB.",
      ".BBBYBBBBBBYBBB.",
      ".BBBBBBBBBBBBBB.",
      ".DDDDDDDDDDDDDD.",
      "................",
    ],
  },
  batman: {
    pal: {
      G: "#2b2f3a",
      K: "#0c0c11",
      W: "#ffffff",
      S: "#d9a066",
      Y: "#f7c948",
    },
    rows: [
      "................",
      "..GG........GG..",
      "..GG........GG..",
      "..GGGGGGGGGGGG..",
      "..GGGGGGGGGGGG..",
      "..GWWGGGGGGWWG..",
      "..GGGGGGGGGGGG..",
      "...SSSSSSSSSS...",
      "...SSSSSSSSSS...",
      "....SSSSSSSS....",
      "..KKKKKKKKKKKK..",
      ".KKKKGGGGGGKKKK.",
      ".KKKGGYYYYGGKKK.",
      ".KKKKGGGGGGKKKK.",
      ".KKKKKKKKKKKKKK.",
      "................",
    ],
  },
  superman: {
    pal: {
      H: "#15151d",
      S: "#eec39b",
      K: "#15151d",
      B: "#2456c8",
      R: "#d42a2a",
      Y: "#f7c948",
    },
    rows: [
      "................",
      "...HHHHHHHHHH...",
      "..HHHHHHHHHHHH..",
      "..HHSSSSSSSSHH..",
      "..HSSSSSSSSSSH..",
      "..SSSSSSSSSSSS..",
      "..SSKSSSSSSKSS..",
      "..SSSSSSSSSSSS..",
      "...SSSSSSSSSS...",
      "....SSSSSSSS....",
      ".RRBBBBBBBBBBR..",
      ".RRBBYYYYBBBRR..",
      ".RRBBBRRBBBBRR..",
      "..BBBBBBBBBBB...",
      "..BBBBBBBBBBB...",
      "................",
    ],
  },
  mulherMaravilha: {
    pal: {
      H: "#241a16",
      S: "#eec39b",
      K: "#15151d",
      G: "#f7c948",
      R: "#d42a2a",
    },
    rows: [
      "................",
      "...HHHHHHHHHH...",
      "..HHHHHHHHHHHH..",
      "..HHGGGGGGGGHH..",
      "..HHGGGRRGGHHH..",
      "..HHSSSSSSSHHH..",
      "..HSSSSSSSSSSH..",
      "..HSKSSSSSSKSH..",
      "..HSSSSSSSSSSH..",
      "..HHSSSSSSSHH...",
      "..HHSSSSSSHH....",
      "...RRRRRRRR.....",
      "...RRGGGGRR.....",
      "...RRRRRRRR.....",
      "....RRRRRR......",
      "................",
    ],
  },
  kratos: {
    pal: {
      P: "#e9e1cf",
      R: "#c22727",
      K: "#15151d",
      D: "#3a3230",
      S: "#c89878",
    },
    rows: [
      "................",
      "....PPPPPPPP....",
      "...PPPPPPPPPP...",
      "..PPPRRPPPPPPP..",
      "..PPPRRPPPPPPP..",
      "..PPPRRPPPPPPP..",
      "..PPPKKPPKKPPP..",
      "..PPPPPPPPPPPP..",
      "...PPPDDDDPPP...",
      "...PDDDDDDDDP...",
      "....DDDDDDDD....",
      "...DDDDDDDDDD...",
      "..SSSSSSSSSSSS..",
      ".SSSSRSSSSSSSSS.",
      ".SSSSSSSSSSSSSS.",
      "................",
    ],
  },
  magneto: {
    pal: {
      R: "#c0272d",
      D: "#8c1d22",
      S: "#c99b72",
      K: "#15151d",
      P: "#6a2a91",
    },
    rows: [
      "................",
      "....RRRRRRRR....",
      "...RRRRRRRRRR...",
      "..RRRRRRRRRRRR..",
      "..RRDRRRRRRDRR..",
      "..RRSSSSSSSSRR..",
      "..RRSSSSSSSSRR..",
      "..RRSKSSSSKSRR..",
      "..RRSSSSSSSSRR..",
      "...SSSSSSSSSS...",
      "....SSSSSSSS....",
      "..PPPPPPPPPPPP..",
      ".PPPPRRRRPPPPPP.",
      ".PPPPPPPPPPPPPP.",
      ".PPPPPPPPPPPPPP.",
      "................",
    ],
  },
  xavier: {
    pal: {
      S: "#eec39b",
      K: "#15151d",
      U: "#23232e",
      W: "#f2f2f2",
      T: "#7a1f2b",
    },
    rows: [
      "................",
      "....SSSSSSSS....",
      "...SSSSSSSSSS...",
      "..SSSSSSSSSSSS..",
      "..SSSSSSSSSSSS..",
      "..SSKSSSSSSKSS..",
      "..SSSSSSSSSSSS..",
      "...SSSSSSSSSS...",
      "....SSSSSSSS....",
      ".....SSSSSS.....",
      "..UUUWWWWWWUUU..",
      ".UUUUWWTTWWUUUU.",
      ".UUUUUWTTWUUUUU.",
      ".UUUUUUUUUUUUUU.",
      ".UUUUUUUUUUUUUU.",
      "................",
    ],
  },
  thanos: {
    pal: {
      G: "#f7c948",
      P: "#7a4fa3",
      D: "#5b3780",
      K: "#15151d",
      B: "#2456c8",
    },
    rows: [
      "................",
      "...GGGGGGGGGG...",
      "..GGPPPPPPPPGG..",
      "..GPPPPPPPPPPG..",
      "..GPPPPPPPPPPG..",
      "..GPPKPPPPKPPG..",
      "..GPPPPPPPPPPG..",
      "...PPDDDDDDPP...",
      "...PPDPPPPDPP...",
      "....DDDDDDDD....",
      ".....DDDDDD.....",
      "..GGGGGGGGGGGG..",
      ".GGGGBBBBBBGGGG.",
      ".GGGGBBBBBBGGGG.",
      ".GGGGGGGGGGGGGG.",
      "................",
    ],
  },
};

type CharacterInfo = {
  key: string;
  desc: string;
  stats: { PODER: number; DEFESA: number; AGILIDADE: number; ESPECIAL: number };
};

/** Descrições e atributos do concept, por nome da peça. */
const CHARACTER_INFO: Record<string, CharacterInfo> = {
  Wolverine: {
    key: "wolverine",
    desc: "O mutante das garras de adamantium e do fator de cura, com presença de sobra na prateleira.",
    stats: { PODER: 9, DEFESA: 7, AGILIDADE: 8, ESPECIAL: 10 },
  },
  Batman: {
    key: "batman",
    desc: "O Cavaleiro das Trevas de Gotham, em pose de vigia. Clássico absoluto das encomendas da TONART, nas escalas 1/6 e 1/10.",
    stats: { PODER: 7, DEFESA: 8, AGILIDADE: 8, ESPECIAL: 9 },
  },
  Superman: {
    key: "superman",
    desc: "O Homem de Aço, símbolo máximo dos quadrinhos. Peça de presença garantida em qualquer coleção de heróis.",
    stats: { PODER: 10, DEFESA: 10, AGILIDADE: 9, ESPECIAL: 8 },
  },
  "Mulher Maravilha": {
    key: "mulherMaravilha",
    desc: "A princesa de Themyscira em versão de 29 cm (escala 1/8) já produzida pelo estúdio — tiara dourada e acabamento artesanal.",
    stats: { PODER: 9, DEFESA: 8, AGILIDADE: 8, ESPECIAL: 9 },
  },
  Kratos: {
    key: "kratos",
    desc: "O Fantasma de Esparta, direto de God of War. Barba, tatuagem vermelha e cara de poucos amigos — do jeito que o fã gosta.",
    stats: { PODER: 10, DEFESA: 8, AGILIDADE: 6, ESPECIAL: 9 },
  },
  Magneto: {
    key: "magneto",
    desc: "O mestre do magnetismo, com seu elmo vermelho inconfundível. Um dos vilões mais imponentes já modelados pela TONART.",
    stats: { PODER: 9, DEFESA: 7, AGILIDADE: 6, ESPECIAL: 10 },
  },
  "Professor Xavier": {
    key: "xavier",
    desc: "O fundador dos X-Men, Charles Xavier — a mente mais poderosa do universo mutante, em versão colecionável sob encomenda.",
    stats: { PODER: 6, DEFESA: 5, AGILIDADE: 3, ESPECIAL: 10 },
  },
  Thanos: {
    key: "thanos",
    desc: "O Titã Louco em peça de respeito: porte gigante e presença de chefão final. Para quem quer o centro da coleção ocupado.",
    stats: { PODER: 10, DEFESA: 10, AGILIDADE: 5, ESPECIAL: 10 },
  },
};

function drawPortrait(canvas: HTMLCanvasElement | null, key: string) {
  const art = MAPS[key];
  if (!art || !canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const size = canvas.width;
  const cell = size / 16;
  ctx.fillStyle = "#050403";
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < art.rows.length && y < 16; y += 1) {
    const row = art.rows[y];
    for (let x = 0; x < row.length && x < 16; x += 1) {
      const ch = row.charAt(x);
      if (ch === "." || !art.pal[ch]) continue;
      ctx.fillStyle = art.pal[ch];
      ctx.fillRect(
        Math.floor(x * cell),
        Math.floor(y * cell),
        Math.ceil(cell),
        Math.ceil(cell),
      );
    }
  }
}

function PixelPortrait({
  artKey,
  size,
  label,
  className,
}: {
  artKey: string;
  size: number;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    drawPortrait(ref.current, artKey);
  }, [artKey]);
  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      aria-label={label}
      className={className}
    />
  );
}

type Filter = "todos" | ShowcaseUniverse;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "marvel", label: "Marvel" },
  { id: "dc", label: "DC" },
  { id: "games", label: "Games" },
];

const UNIVERSE_LABELS: Record<ShowcaseUniverse, string> = {
  marvel: "Marvel",
  dc: "DC",
  games: "Games",
};

export function NovaHomeShowcase({
  sounds,
}: {
  sounds: ReturnType<typeof useArcadeSounds>;
}) {
  const showcase = getLocalFallbackShowcase();
  const pricing = usePricingSettings();
  const [filter, setFilter] = useState<Filter>("todos");
  const [selectedCharacter, setSelectedCharacter] = useState(
    showcase[0]?.character ?? "",
  );
  const [roulette, setRoulette] = useState(false);
  const rouletteTimer = useRef<number | null>(null);
  const lastHover = useRef(-1);
  const lastHoverAt = useRef(0);

  const filtered = useMemo(
    () =>
      filter === "todos"
        ? showcase
        : showcase.filter((entry) => entry.universe === filter),
    [filter, showcase],
  );
  const selected =
    filtered.find((entry) => entry.character === selectedCharacter) ??
    filtered[0];
  const selectedIndex = selected
    ? showcase.findIndex((entry) => entry.character === selected.character)
    : -1;

  useEffect(
    () => () => {
      if (rouletteTimer.current !== null) {
        window.clearInterval(rouletteTimer.current);
      }
    },
    [],
  );

  const select = (character: string, playSound = true) => {
    setSelectedCharacter(character);
    if (playSound) sounds.play("jingle");
  };

  const step = (direction: 1 | -1) => {
    if (filtered.length === 0) return;
    const pos = filtered.findIndex(
      (entry) => entry.character === selected?.character,
    );
    const next =
      filtered[
        ((pos < 0 ? 0 : pos) + direction + filtered.length) % filtered.length
      ];
    select(next.character);
  };

  const changeFilter = (next: Filter) => {
    setFilter(next);
    sounds.play("blip");
    const nextList =
      next === "todos"
        ? showcase
        : showcase.filter((entry) => entry.universe === next);
    if (
      nextList.length > 0 &&
      !nextList.some((entry) => entry.character === selectedCharacter)
    ) {
      setSelectedCharacter(nextList[0].character);
    }
  };

  const startRoulette = () => {
    if (roulette || filtered.length <= 1) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pick = () =>
      filtered[Math.floor(Math.random() * filtered.length)].character;
    if (reducedMotion) {
      select(pick());
      return;
    }
    setRoulette(true);
    const finalPick = pick();
    let hops = 0;
    rouletteTimer.current = window.setInterval(() => {
      const hop = pick();
      setSelectedCharacter(hop);
      sounds.play("tick");
      hops += 1;
      if (hops > 7) {
        if (rouletteTimer.current !== null) {
          window.clearInterval(rouletteTimer.current);
        }
        setRoulette(false);
        select(finalPick);
      }
    }, 70);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        return;
      }
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      step(event.key === "ArrowRight" ? 1 : -1);
      event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, selected]);

  if (!selected) return null;

  const info = CHARACTER_INFO[selected.character];
  const effectivePricing = resolveNovaHomePricing(pricing);
  const entry = effectivePricing
    ? calculateDepositForPrice(selected.price, effectivePricing)
    : null;
  const scaleLabel =
    selected.scale && selected.heightCm
      ? `${selected.scale} · ${selected.heightCm} cm`
      : (selected.scale ?? "1/6 · 1/10");
  const buyNote =
    entry !== null
      ? `Entrada de ${currency.format(entry)} via Pix confirma a encomenda e inicia a produção. O restante (${currency.format(selected.price - entry)} pela referência) é pago antes do envio, no Pix ou no cartão. Valor só da peça, sem frete — o frete é calculado no direct.`
      : "Entrada via Pix confirma a encomenda e inicia a produção. O restante é pago antes do envio, no Pix ou no cartão. Valor só da peça, sem frete — o frete é calculado no direct.";

  return (
    <section
      id="personagens"
      aria-label="Personagens"
      className="scroll-mt-24 px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <NovaHomeSectionTitle
          tag="// Select your fighter"
          title={
            <>
              Escolha o <Gold>personagem</Gold>,
              <br />a gente constrói a peça
            </>
          }
          intro="É a tela de seleção da TONART: escolha um modelo na grade e veja a peça em destaque, com atributos, valor de referência e entrada. Não achou o seu? Anime, games, heróis, vilões, terror, esporte… qualquer personagem pode ser encomendado no direct."
        />

        <div
          className="mb-5 flex flex-wrap gap-2"
          role="group"
          aria-label="Filtrar por universo"
        >
          {FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={filter === option.id}
              disabled={roulette}
              onClick={() => changeFilter(option.id)}
              className={`inline-flex min-h-11 items-center px-4 text-[13px] font-bold uppercase tracking-[0.12em] shadow-[0_3px_0_#000] transition-colors disabled:opacity-50 ${focus} ${
                filter === option.id
                  ? "border-2 border-[#f5b90d] bg-[#f5b90d] text-[#191204] shadow-[0_3px_0_#b97e04]"
                  : "border-2 border-[#3a2f14] bg-[#14110a] text-[#b3a888] hover:border-[#b97e04] hover:text-[#f7f1de]"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p
          className="mb-5 text-[13px] font-semibold uppercase tracking-[0.1em] text-[#7d735c]"
          aria-live="polite"
        >
          <b className="text-[#ffd94d]">{filtered.length}</b> modelo
          {filtered.length === 1 ? "" : "s"} na grade
        </p>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(300px,420px)_1fr]">
          <div className="order-2 lg:order-1">
            <p className="mb-2 flex items-center justify-between text-[12px] font-bold uppercase tracking-[0.14em] text-[#b3a888]">
              <span>Selecione o modelo</span>
              <span className="text-[#e2483d]">1P</span>
            </p>
            <div
              className="nova-showcase-tiles grid gap-2 lg:gap-3"
              aria-label="Modelos em destaque"
            >
              {filtered.map((item) => {
                const active = item.character === selected.character;
                const itemInfo = CHARACTER_INFO[item.character];
                return (
                  <button
                    key={item.character}
                    type="button"
                    aria-pressed={active}
                    aria-label={`Selecionar ${item.character}`}
                    disabled={roulette}
                    onMouseEnter={() => {
                      const now = Date.now();
                      if (
                        item.character !== selected.character &&
                        now - lastHoverAt.current > 50
                      ) {
                        sounds.play("blip");
                      }
                      lastHover.current = showcase.findIndex(
                        (e) => e.character === item.character,
                      );
                      lastHoverAt.current = now;
                    }}
                    onClick={() => select(item.character)}
                    className={`relative border-[3px] px-2 pb-3 pt-3 text-center shadow-[0_4px_0_#000] transition-colors disabled:opacity-50 ${focus} ${
                      active
                        ? "border-[#f5b90d] bg-[linear-gradient(180deg,#2a230b,#14110a)] shadow-[0_4px_0_#000,0_0_0_2px_#000,0_0_18px_rgba(245,185,13,0.35)]"
                        : "border-[#3a2f14] bg-[linear-gradient(180deg,#1a160d,#14110a)] hover:border-[#b97e04]"
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-[14px] left-1/2 z-[2] -translate-x-1/2 animate-[nova-bob_0.5s_steps(2)_infinite_alternate] whitespace-nowrap bg-[#e2483d] px-2 py-1 text-[11px] font-bold tracking-[0.06em] text-white shadow-[0_2px_0_#000]"
                      >
                        1P ▼
                      </span>
                    )}
                    {itemInfo ? (
                      <PixelPortrait
                        artKey={itemInfo.key}
                        size={160}
                        label={`Retrato pixel art de ${item.character}`}
                        className="mx-auto mb-2 block aspect-square w-full max-w-[132px] border-2 border-black bg-[#050403] [image-rendering:pixelated]"
                      />
                    ) : null}
                    <span className="block text-[15px] font-bold uppercase leading-[1.35] tracking-[0.05em] text-[#f7f1de]">
                      {item.character}
                    </span>
                    <span
                      className={`mt-1 block text-[11.5px] uppercase tracking-[0.12em] ${
                        active ? "text-[#ffd94d]" : "text-[#b3a888]"
                      }`}
                    >
                      {UNIVERSE_LABELS[item.universe]} ·{" "}
                      {currency.format(item.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="order-1 lg:order-2">
            <p className="mb-2 flex items-center justify-between text-[12px] font-bold uppercase tracking-[0.14em] text-[#b3a888]">
              <span>Em destaque</span>
              <span>Stage 01</span>
            </p>
            <div className="relative overflow-hidden border-[3px] border-[#3a2f14] bg-[linear-gradient(180deg,#161207,#0a0803)] px-5 py-6 shadow-[0_6px_0_#000,inset_0_0_60px_rgba(0,0,0,0.55)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(255,255,255,0.028)_0_1px,transparent_1px_3px)]"
              />
              <div className="relative z-[1] mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px] font-bold uppercase tracking-[0.14em]">
                <span className="text-[#e2483d]">▶ Player 1</span>
                <span className="text-[#ffd94d]" aria-live="polite">
                  {selectedIndex + 1} / {showcase.length}
                </span>
                <span className="text-[#b3a888]">Modo encomenda</span>
              </div>
              <div className="relative z-[1] text-center">
                {info ? (
                  <PixelPortrait
                    artKey={info.key}
                    size={480}
                    label={`Retrato pixel art de ${selected.character}`}
                    className="mx-auto aspect-square w-[min(400px,82vw)] border-[3px] border-black bg-[#050403] shadow-[0_0_0_2px_#3a2f14,0_0_34px_rgba(245,185,13,0.16)] [image-rendering:pixelated]"
                  />
                ) : null}
              </div>
              <h3
                className="relative z-[1] mt-4 text-center text-[clamp(16px,3.2vw,26px)] uppercase leading-[1.5] text-[#f5b90d] [text-shadow:3px_3px_0_#000]"
                style={{ fontFamily: "'Press Start 2P', monospace" }}
                aria-live="polite"
              >
                {selected.character}
              </h3>
              <p className="relative z-[1] mb-2 mt-1 text-center text-[12px] font-semibold uppercase tracking-[0.22em] text-[#ff8a1e]">
                Universo {UNIVERSE_LABELS[selected.universe]} · Estatueta
                artesanal
              </p>
              {info ? (
                <p className="relative z-[1] mx-auto mb-4 max-w-[520px] text-center text-[16px] leading-[1.55] text-[#b3a888]">
                  {info.desc}
                </p>
              ) : null}
              {info ? (
                <>
                  <div className="relative z-[1] mx-auto mb-2 max-w-[520px]">
                    {(
                      Object.keys(info.stats) as (keyof typeof info.stats)[]
                    ).map((stat) => {
                      const value = info.stats[stat];
                      return (
                        <div
                          key={stat}
                          className="mb-2 grid grid-cols-[104px_1fr_30px] items-center gap-2"
                        >
                          <span className="text-[11px] font-bold tracking-[0.1em] text-[#b3a888]">
                            {stat}
                          </span>
                          <span className="h-[14px] border-2 border-black bg-[#050403] p-[2px] shadow-[inset_0_0_0_1px_#3a2f14]">
                            <span
                              className={`block h-full transition-[width] duration-500 ${
                                value >= 10
                                  ? "bg-[repeating-linear-gradient(90deg,#e2483d_0_10px,#a52a23_10px_12px)]"
                                  : "bg-[repeating-linear-gradient(90deg,#f5b90d_0_10px,#b97e04_10px_12px)]"
                              }`}
                              style={{ width: `${value * 10}%` }}
                            />
                          </span>
                          <span className="text-right text-[14px] font-bold text-[#f5b90d]">
                            {value}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="relative z-[1] mx-auto mb-5 max-w-[520px] text-center text-[12.5px] leading-[1.45] text-[#7d735c]">
                    Atributos PODER, DEFESA, AGILIDADE e ESPECIAL são
                    ilustrativos, só para a brincadeira de fliperama — não
                    descrevem a peça real.
                  </p>
                </>
              ) : null}
              <div className="relative z-[1] mx-auto grid max-w-[520px] grid-cols-1 gap-x-4 gap-y-2 border-2 border-[#3a2f14] bg-[#14110a] p-4 sm:grid-cols-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b3a888]">
                    Valor de referência (só a peça, sem frete)
                  </span>
                  <div className="mt-1 text-[16px] font-bold tracking-[0.03em] text-[#f5b90d]">
                    {currency.format(selected.price)}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b3a888]">
                    Entrada p/ encomendar
                  </span>
                  <div className="mt-1 text-[16px] font-bold tracking-[0.03em] text-[#51e07a]">
                    {entry !== null
                      ? `${currency.format(entry)} no Pix`
                      : "Entrada via Pix"}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b3a888]">
                    Escalas
                  </span>
                  <div className="mt-1 text-[16px] font-bold tracking-[0.03em] text-[#f7f1de]">
                    {scaleLabel}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b3a888]">
                    Produção
                  </span>
                  <div className="mt-1 text-[16px] font-bold tracking-[0.03em] text-[#f7f1de]">
                    Artesanal
                  </div>
                </div>
                <p className="col-span-full mt-1 text-[13px] leading-[1.5] text-[#b3a888]">
                  {buyNote}
                </p>
              </div>
              <div className="relative z-[1] mt-5 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  disabled={roulette}
                  aria-label="Personagem anterior"
                  className={`inline-flex min-h-12 items-center border-2 border-[#3a2f14] bg-[#14110a] px-4 text-[14px] font-bold uppercase tracking-[0.08em] text-[#f7f1de] shadow-[0_4px_0_#000] hover:border-[#f5b90d] disabled:opacity-50 ${focus}`}
                >
                  ◀
                </button>
                <a
                  href={DIRECT_URL}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => sounds.play("coin")}
                  className={`inline-flex min-h-12 items-center bg-[#f5b90d] px-5 text-[15px] font-bold uppercase tracking-[0.06em] text-[#191204] shadow-[0_5px_0_#b97e04] hover:bg-[#ffd94d] active:translate-y-1 active:shadow-[0_1px_0_#b97e04] ${focus}`}
                >
                  Encomendar no direct ▸
                </a>
                <button
                  type="button"
                  onClick={startRoulette}
                  disabled={roulette || filtered.length <= 1}
                  className={`inline-flex min-h-12 items-center border-2 border-[#3a2f14] bg-[#14110a] px-4 text-[14px] font-bold uppercase tracking-[0.08em] text-[#f7f1de] shadow-[0_4px_0_#000] hover:border-[#f5b90d] disabled:opacity-50 ${focus}`}
                >
                  {roulette ? "Sorteando…" : "Aleatório"}
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  disabled={roulette}
                  aria-label="Próximo personagem"
                  className={`inline-flex min-h-12 items-center border-2 border-[#3a2f14] bg-[#14110a] px-4 text-[14px] font-bold uppercase tracking-[0.08em] text-[#f7f1de] shadow-[0_4px_0_#000] hover:border-[#f5b90d] disabled:opacity-50 ${focus}`}
                >
                  ▶
                </button>
              </div>
            </div>
          </div>
        </div>
        <p className="mt-6 max-w-[720px] text-[16px] leading-[1.55] text-[#b3a888]">
          Os retratos são pixel art ilustrativa dos modelos, e os valores são
          referências de peças já produzidas pelo estúdio — cada nova encomenda
          é orçada no direct. Os preços da vitrine são só da peça, sem frete — o
          frete é calculado no atendimento, conforme o seu endereço. Dica: use
          os botões ◀ ▶ no palco ou as setas do teclado para trocar de
          personagem, e a tecla M para ligar ou desligar o som.
        </p>
      </div>
    </section>
  );
}
