import { useEffect, useState } from "react";
import {
  approvedTestimonials,
  type ApprovedTestimonial,
} from "@/services/content/approved-testimonials";
import {
  catalogImageSaveGuardClassName,
  catalogImageSaveGuardProps,
} from "../catalog/catalog-image-save-guard";

const HIGHLIGHTS_URL =
  "https://www.instagram.com/stories/highlights/18050955766528330/";
const DIRECT_URL = "https://ig.me/m/tonecosstudios";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

const AUTO_ADVANCE_MS = 6000;

type DeliveryCard = {
  image: string;
  alt: string;
  tag: string;
  video?: boolean;
  title: string;
  note?: string;
  quote?: string;
  watch?: boolean;
  feature?: boolean;
};

// Entregas — Fase 3 da evolução em fases da LandingPage
// (folha SITE-HOME-F3-PREP-2026-12-22).
//
// Conteúdo migrado de src/components/nova-home/NovaHomeDeliveries.tsx:
// estatísticas da loja, grade de peças entregues com fotos do destaque
// "Entregues" do Instagram da loja e o carrossel "Quem recebeu,
// recomenda" ligado no MESMO manifesto approved-testimonials.json —
// o manifesto é o portão único: depoimento novo só entra editando o
// manifesto, com fonte no destaque público. O visual é o da landing
// (escuro/dourado, superfícies neutras, tipografia limpa), não o arcade
// da NovaHome (bordas marrons, faixa tracejada, sons de fliperama).
// Regras herdadas: nome de cliente no máximo o primeiro, e só via
// manifesto; cartão de entrega nunca traz nome; manifesto vazio = a
// seção não renderiza (fail-closed).
//
// Decisões da folha aplicadas neste PR:
// 4.1 — a frase do cartão do Kratos é a do manifesto ("Esse veio
// 100%", Jeferson): uma fonte só por cliente/peça, sem as duas versões
// soltas ("ficou top demais!" sai).
// 4.2 — o cartão "Morpheus e outros" APOSENTA: a foto é da prateleira
// do cliente e o Morpheus não é peça da Tonecos; a grade fica com 10
// cartões, só com peças da loja.
const DELIVERIES: DeliveryCard[] = [
  {
    image: "/nova-home/ent-diorama.jpg",
    alt: "Quadro do vídeo do diorama Wolverine contra Dentes-de-Sabre sendo segurado pelo cliente",
    tag: "▶ Vídeo",
    video: true,
    title: "Diorama Wolverine vs Dentes-de-Sabre",
    note: "A peça mais presente do destaque — 4 aparições.",
    quote:
      "Recebi a peça e gostei muito do trabalho de vcs. Comprarei novamente",
    watch: true,
    feature: true,
  },
  {
    image: "/nova-home/ent-hulk.jpg",
    alt: "Hulk gigante em escala 1/4, rugindo sobre base de pedra, exposto numa loja de discos",
    tag: "Foto do story",
    title: "Hulk gigante · escala 1/4",
    note: "A maior peça do destaque, exposta na loja do cliente.",
  },
  {
    image: "/nova-home/ent-thundercats.jpg",
    alt: "Os cinco vilões dos ThunderCats entregues, com Mumm-Ra ao centro",
    tag: "Foto do story",
    title: "ThunderCats · os vilões",
    quote:
      "Ficaram perfeitos e são um dos destaques da minha coleção… trabalho impecável",
  },
  {
    image: "/nova-home/ent-kratos.jpg",
    alt: "Estatueta do Kratos, de God of War, erguendo o machado Leviatã — 37 cm, escala 1/6",
    tag: "Foto do story",
    title: "Kratos 1/6 · 37 cm",
    quote: "Esse veio 100%",
  },
  {
    image: "/nova-home/ent-lotr.jpg",
    alt: "Estatuetas de Gimli, Legolas e Gollum, de O Senhor dos Anéis, na casa do cliente",
    tag: "Foto do story",
    title: "O Senhor dos Anéis",
    note: "Gimli, Legolas e Gollum — “Entregue com sucesso”, foto enviada pelo cliente.",
  },
  {
    image: "/nova-home/ent-mulher-hulk.jpg",
    alt: "Estatueta da Mulher-Hulk fisiculturista segurando uma barra de peso",
    tag: "Foto do story",
    title: "Mulher-Hulk",
    quote: "É muito linda — amor, obrigada por essa surpresa",
  },
  {
    image: "/nova-home/ent-flash.jpg",
    alt: "Estatueta do Flash segurando a máscara do Flash Reverso, sobre base com raios dourados",
    tag: "Foto do story",
    title: "Flash",
    note: "Segurando a máscara do Flash Reverso, já na estante do cliente.",
  },
  {
    image: "/nova-home/ent-sauron.jpg",
    alt: "Estatueta do Sauron, de O Senhor dos Anéis, de armadura negra com elmo de espigões e maça, sobre base de caveiras",
    tag: "Foto do story",
    title: "Sauron",
    note: "O Senhor dos Anéis.",
  },
  {
    image: "/nova-home/ent-terror.jpg",
    alt: "Coleção de terror do cliente: Jack Torrance, Ghostface, Art the Clown e Freddy Krueger",
    tag: "Foto do story",
    title: "Coleção de terror",
    note: "Jack Torrance, Ghostface, Art the Clown e Freddy Krueger — “Mais alguns entregues”, fotos do cliente.",
  },
  {
    image: "/nova-home/ent-prateleira.jpg",
    alt: "Prateleira do cliente com peças entregues pela Tonecos",
    tag: "Foto do story",
    title: "Prateleira do cliente",
    note: "Foto da prateleira enviada pelo cliente.",
  },
];

const STATS = [
  { value: "150+", label: "Peças entregues" },
  { value: "100%", label: "Feitas e pintadas à mão" },
  { value: "BR", label: "Envio para todo o Brasil" },
];

export function LandingDeliveries({
  testimonials = approvedTestimonials,
}: {
  testimonials?: readonly ApprovedTestimonial[];
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const count = testimonials.length;

  useEffect(() => {
    if (count <= 1 || paused) return;
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(
      () => setIndex((current) => (current + 1) % count),
      AUTO_ADVANCE_MS,
    );
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;
  const go = (next: number) => setIndex((next + count) % count);

  return (
    <section
      id="entregas"
      aria-label="Entregas"
      className="relative scroll-mt-24 border-y border-[hsl(var(--gold-accent)/0.12)] bg-[hsl(0,0%,5%)] px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[hsl(var(--gold-accent))]">
          Entregas
        </p>
        <h2 className="mt-4 max-w-xl text-3xl font-semibold uppercase leading-tight tracking-[0.035em] text-white sm:text-4xl">
          Já chegou na{" "}
          <span className="text-[hsl(var(--gold-accent))]">prateleira</span>
        </h2>
        <p className="mt-5 max-w-2xl text-base leading-7 text-[hsl(0,0%,70%)]">
          Peças reais, já nas mãos de quem encomendou — e o que esses
          clientes disseram quando receberam.
        </p>

        <div
          className="mt-10 grid border border-[hsl(0,0%,14%)] bg-[hsl(0,0%,7%)] sm:grid-cols-3"
          aria-label="Resumo das entregas"
        >
          {STATS.map((stat, statIndex) => (
            <div
              key={stat.label}
              className={`px-5 py-4 ${
                statIndex < STATS.length - 1
                  ? "border-b border-[hsl(0,0%,12%)] sm:border-b-0 sm:border-r"
                  : ""
              }`}
            >
              <b className="block text-[26px] font-bold leading-[1.1] tracking-[0.04em] text-[hsl(var(--gold-accent))]">
                {stat.value}
              </b>
              <span className="mt-2 block text-[12px] font-semibold uppercase leading-[1.5] tracking-[0.12em] text-[hsl(0,0%,52%)]">
                {stat.label}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DELIVERIES.map((card) => (
            <article
              key={card.title}
              className={`flex flex-col overflow-hidden border border-[hsl(0,0%,14%)] bg-[hsl(0,0%,7%)] ${
                card.feature ? "sm:col-span-2" : ""
              }`}
            >
              <div
                className={`relative flex-none overflow-hidden bg-black ${
                  card.feature ? "aspect-[16/9]" : "aspect-[4/5]"
                }`}
              >
                <img
                  src={card.image}
                  alt={card.alt}
                  loading="lazy"
                  className={`absolute inset-0 h-full w-full object-cover object-[center_22%] ${catalogImageSaveGuardClassName}`}
                  {...catalogImageSaveGuardProps}
                />
                <span
                  className={`absolute left-[10px] top-[10px] z-[2] border px-2 py-1 text-[11px] font-bold uppercase tracking-[0.1em] ${
                    card.video
                      ? "border-[hsl(var(--gold-accent))] bg-[hsl(var(--gold-accent))] text-[hsl(0,0%,5%)]"
                      : "border-[hsl(0,0%,14%)] bg-[hsl(0,0%,5%/0.88)] text-[hsl(var(--gold-accent))]"
                  }`}
                >
                  {card.tag}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 px-5 py-4">
                <h3
                  className={`font-semibold uppercase leading-[1.25] tracking-[0.04em] text-[hsl(0,0%,92%)] ${
                    card.feature ? "text-[24px]" : "text-[20px]"
                  }`}
                >
                  {card.title}
                </h3>
                {card.note ? (
                  <p className="text-[15px] leading-[1.5] text-[hsl(0,0%,70%)]">
                    {card.note}
                  </p>
                ) : null}
                {card.quote ? (
                  <p className="border-l-[3px] border-[hsl(var(--gold-accent))] pl-3 text-[15.5px] font-semibold italic leading-[1.5] text-[hsl(0,0%,92%)]">
                    “{card.quote}”
                  </p>
                ) : null}
                {card.watch ? (
                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-3">
                    <a
                      href={HIGHLIGHTS_URL}
                      target="_blank"
                      rel="noreferrer"
                      className={`border-b-2 border-[hsl(var(--gold-accent))] pb-[2px] text-[13px] font-bold uppercase tracking-[0.06em] text-[hsl(var(--gold-accent))] hover:text-white ${focus}`}
                    >
                      Assistir no destaque
                    </a>
                  </div>
                ) : null}
              </div>
            </article>
          ))}
        </div>

        <div
          className="mt-11 border-t border-[hsl(0,0%,12%)] pt-8"
          aria-label="Depoimentos de clientes"
        >
          <h3 className="text-center text-[26px] font-bold uppercase tracking-[0.06em] text-[hsl(0,0%,92%)]">
            Quem recebeu, recomenda
          </h3>
          <p className="mx-auto mb-6 mt-2 max-w-[56ch] text-center text-[16px] leading-[1.55] text-[hsl(0,0%,70%)]">
            Depoimentos reais de clientes que já receberam suas peças da
            TONART.
          </p>
          <div
            className="mx-auto max-w-[760px] overflow-hidden"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            onTouchStart={(event) =>
              setTouchStartX(event.changedTouches[0].clientX)
            }
            onTouchEnd={(event) => {
              if (touchStartX === null) return;
              const dx = event.changedTouches[0].clientX - touchStartX;
              if (Math.abs(dx) > 42) {
                go(index + (dx < 0 ? 1 : -1));
              }
              setTouchStartX(null);
            }}
          >
            <div
              className="flex transition-transform duration-500"
              style={{ transform: `translateX(-${index * 100}%)` }}
            >
              {testimonials.map((slide) => (
                <figure
                  key={`${slide.piece}-${slide.quote}`}
                  className="flex min-h-[210px] w-full flex-none flex-col justify-center gap-5 border border-[hsl(0,0%,14%)] bg-[hsl(0,0%,7%)] px-7 py-8 text-center"
                >
                  <blockquote className="text-[21px] font-semibold leading-[1.5] text-[hsl(0,0%,92%)]">
                    “{slide.quote}”
                  </blockquote>
                  <figcaption>
                    <strong className="block text-[16px] font-bold uppercase tracking-[0.08em] text-[hsl(var(--gold-accent))]">
                      {slide.name ?? slide.piece}
                    </strong>
                    <span className="mt-1 block text-[14.5px] text-[hsl(0,0%,70%)]">
                      {slide.name ? slide.piece : "Depoimento de cliente"}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="Depoimento anterior"
              className={`inline-flex min-h-11 min-w-12 items-center justify-center border border-[hsl(0,0%,14%)] bg-[hsl(0,0%,7%)] px-3 text-[14px] font-bold text-[hsl(0,0%,92%)] hover:border-[hsl(var(--gold-accent))] hover:text-[hsl(var(--gold-accent))] ${focus}`}
            >
              ◀
            </button>
            <div className="flex gap-2">
              {testimonials.map((slide, dotIndex) => (
                <button
                  key={`${slide.piece}-${dotIndex}`}
                  type="button"
                  aria-label={`Ir para o depoimento ${dotIndex + 1}`}
                  aria-current={dotIndex === index ? true : undefined}
                  onClick={() => go(dotIndex)}
                  className={`h-[14px] w-[14px] border p-0 ${
                    dotIndex === index
                      ? "border-[hsl(var(--gold-accent))] bg-[hsl(var(--gold-accent))]"
                      : "border-[hsl(0,0%,14%)] bg-[hsl(0,0%,5%)] hover:border-[hsl(var(--gold-accent))]"
                  } ${focus}`}
                />
              ))}
            </div>
            <span
              className="min-w-11 text-center text-[13px] font-bold tracking-[0.1em] text-[hsl(0,0%,52%)]"
              aria-live="polite"
            >
              {index + 1} / {count}
            </span>
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="Próximo depoimento"
              className={`inline-flex min-h-11 min-w-12 items-center justify-center border border-[hsl(0,0%,14%)] bg-[hsl(0,0%,7%)] px-3 text-[14px] font-bold text-[hsl(0,0%,92%)] hover:border-[hsl(var(--gold-accent))] hover:text-[hsl(var(--gold-accent))] ${focus}`}
            >
              ▶
            </button>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <p className="min-w-[260px] flex-1 text-[16px] leading-[1.55] text-[hsl(0,0%,70%)]">
            Quer ver tudo direto na fonte? O destaque completo está no
            perfil da loja — e a próxima entrega pode ser a sua.
          </p>
          <a
            href={HIGHLIGHTS_URL}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex min-h-12 items-center justify-center border border-[hsl(var(--gold-accent))] bg-transparent px-5 text-sm font-bold uppercase tracking-[0.08em] text-[hsl(var(--gold-accent))] hover:bg-[hsl(var(--gold-accent)/0.12)] ${focus}`}
          >
            Ver o destaque Entregues
          </a>
          <a
            href={DIRECT_URL}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex min-h-12 items-center justify-center bg-[hsl(var(--gold-accent))] px-5 text-sm font-bold uppercase tracking-[0.08em] text-[hsl(0,0%,5%)] hover:brightness-110 ${focus}`}
          >
            Pedir a minha
          </a>
        </div>
      </div>
    </section>
  );
}
