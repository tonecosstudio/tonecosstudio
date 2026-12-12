import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Quote } from "lucide-react";
import {
  ArcadeCard,
  ArcadeSectionTitle,
} from "@/components/arcade/ArcadeLayout";
import {
  approvedTestimonials,
  type ApprovedTestimonial,
} from "@/services/content/approved-testimonials";

const AUTO_ADVANCE_MS = 6000;

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

/**
 * Quem recebeu, recomenda — carrossel de depoimentos da Home.
 *
 * Os depoimentos vêm do manifesto aprovado
 * (approved-testimonials.json): zero registros = a seção não renderiza.
 * Navegação manual com setas e bolinhas, como a paginação do acervo
 * aprovado; avanço automático de 6 s que pausa em hover/foco e respeita
 * a preferência de movimento reduzido.
 */
export function HomeTestimonials({
  testimonials = approvedTestimonials,
}: {
  testimonials?: readonly ApprovedTestimonial[];
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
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

  const testimonial = testimonials[index % count];
  const previous = () => setIndex((current) => (current - 1 + count) % count);
  const next = () => setIndex((current) => (current + 1) % count);

  return (
    <section
      id="entregas"
      aria-label="Quem recebeu, recomenda"
      className="border-t border-[hsl(var(--gold-accent)/0.12)] px-5 py-14 sm:px-8 sm:py-20"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="mx-auto max-w-6xl">
        <ArcadeSectionTitle>QUEM RECEBEU, RECOMENDA</ArcadeSectionTitle>
        <ArcadeCard className="mx-auto max-w-3xl px-6 py-8 sm:px-10">
          <Quote
            size={28}
            aria-hidden="true"
            className="text-[hsl(var(--gold-accent))]"
          />
          <blockquote className="mt-5 text-lg leading-8 text-[hsl(0,0%,88%)] sm:text-xl">
            “{testimonial.quote}”
          </blockquote>
          <figcaption className="mt-6 text-sm text-[hsl(0,0%,70%)]">
            <span className="font-semibold text-white">
              {testimonial.name ?? "Depoimento de cliente"}
            </span>
            <span className="mx-2 text-[hsl(var(--gold-accent))]">·</span>
            <span>{testimonial.piece}</span>
          </figcaption>
        </ArcadeCard>
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={previous}
            aria-label="Depoimento anterior"
            className={`inline-flex min-h-11 min-w-11 items-center justify-center border border-[hsl(var(--gold-accent)/0.4)] text-[hsl(var(--gold-accent))] hover:bg-[hsl(var(--gold-accent)/0.1)] ${focus}`}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <div className="flex items-center gap-2" aria-label="Depoimentos">
            {testimonials.map((_, dotIndex) => (
              <button
                key={dotIndex}
                type="button"
                aria-current={dotIndex === index ? true : undefined}
                aria-label={`Ir para o depoimento ${dotIndex + 1}`}
                onClick={() => setIndex(dotIndex)}
                className={`h-2.5 w-2.5 rounded-full transition-colors ${
                  dotIndex === index
                    ? "bg-[hsl(var(--gold-accent))]"
                    : "bg-[hsl(0,0%,30%)] hover:bg-[hsl(0,0%,50%)]"
                } ${focus}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={next}
            aria-label="Próximo depoimento"
            className={`inline-flex min-h-11 min-w-11 items-center justify-center border border-[hsl(var(--gold-accent)/0.4)] text-[hsl(var(--gold-accent))] hover:bg-[hsl(var(--gold-accent)/0.1)] ${focus}`}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <span className="text-xs tabular-nums text-[hsl(0,0%,60%)]">
            {index + 1} / {count}
          </span>
        </div>
      </div>
    </section>
  );
}
