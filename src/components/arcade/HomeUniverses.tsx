import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import {
  ArcadeCard,
  ArcadeSectionTitle,
} from "@/components/arcade/ArcadeLayout";
import { PUBLIC_ROUTES } from "@/config/routes";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

/**
 * Universo TONART — seção da Nova Home.
 *
 * Dois universos do concept: ninja (anime e mangá), que liga para a
 * coleção Akatsuki na própria página, e guerreiro (games e fantasia),
 * que abre o catálogo de universos. O terceiro cartão leva a todos os
 * modelos. Só aponta para rotas que existem (ou âncora na página).
 */
const DESTINATIONS = [
  {
    kind: "anchor" as const,
    to: "#colecao-akatsuki",
    title: "Anime e mangá",
    description:
      "Ninjas e heróis do universo ninja — a coleção Akatsuki em 1/10.",
  },
  {
    kind: "route" as const,
    to: PUBLIC_ROUTES.catalog,
    title: "Games e fantasia",
    description: "Guerreiros de games e fantasia no acervo.",
  },
  {
    kind: "route" as const,
    to: PUBLIC_ROUTES.catalogModels,
    title: "Ver todos os modelos",
    description: "Todos os modelos publicados em um só lugar.",
  },
] as const;

export function HomeUniverses() {
  return (
    <section
      id="universos"
      aria-label="Universo TONART"
      className="border-t border-[hsl(var(--gold-accent)/0.12)] px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <ArcadeSectionTitle>UNIVERSO TONART</ArcadeSectionTitle>
        <p className="mx-auto -mt-4 mb-10 max-w-xl text-center text-sm leading-7 text-[hsl(0,0%,70%)]">
          O acervo reúne personagens de vários universos. Explore por universo
          ou veja todos os modelos.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          {DESTINATIONS.map((destination) => (
            <ArcadeCard key={destination.title} className="h-full">
              {destination.kind === "anchor" ? (
                <a
                  href={destination.to}
                  className={`flex min-h-11 h-full flex-col px-5 py-6 ${focus}`}
                >
                  <span className="flex items-center justify-between gap-4">
                    <h3
                      className="text-2xl font-black uppercase leading-none tracking-wide text-white"
                      style={{ fontFamily: "'Bebas Neue', Impact, sans-serif" }}
                    >
                      {destination.title}
                    </h3>
                    <ArrowRight
                      size={18}
                      aria-hidden="true"
                      className="shrink-0 text-[hsl(var(--gold-accent))]"
                    />
                  </span>
                  <span className="mt-3 text-sm leading-6 text-[hsl(0,0%,70%)]">
                    {destination.description}
                  </span>
                </a>
              ) : (
                <Link
                  to={destination.to}
                  className={`flex min-h-11 h-full flex-col px-5 py-6 ${focus}`}
                >
                  <span className="flex items-center justify-between gap-4">
                    <h3
                      className="text-2xl font-black uppercase leading-none tracking-wide text-white"
                      style={{ fontFamily: "'Bebas Neue', Impact, sans-serif" }}
                    >
                      {destination.title}
                    </h3>
                    <ArrowRight
                      size={18}
                      aria-hidden="true"
                      className="shrink-0 text-[hsl(var(--gold-accent))]"
                    />
                  </span>
                  <span className="mt-3 text-sm leading-6 text-[hsl(0,0%,70%)]">
                    {destination.description}
                  </span>
                </Link>
              )}
            </ArcadeCard>
          ))}
        </div>
      </div>
    </section>
  );
}
