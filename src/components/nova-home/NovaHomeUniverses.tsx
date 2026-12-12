import { Gold, NovaHomeSectionTitle } from "./NovaHomeSectionTitle";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

/**
 * Universos — seção da Nova Home, fiel ao concept: dois cartões com as
 * ilustrações pixel art dos mundos que mais passam pela bancada
 * (anime & mangá, games & fantasia), com tags e o botão de cada um.
 */
export function NovaHomeUniverses() {
  return (
    <section
      id="universos"
      aria-label="Universos"
      className="scroll-mt-24 px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <NovaHomeSectionTitle
          tag="// Stage select"
          title={
            <>
              Um universo inteiro
              <br />
              cabe na <Gold>prateleira</Gold>
            </>
          }
          intro="Ilustrações em pixel art dos mundos que mais passam pela bancada da TONART. A sua peça de verdade é outra história: modelada e pintada à mão, a partir do personagem que você escolher."
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <article className="border-2 border-[#3a2f14] bg-[#14110a]">
            <figure className="m-0 aspect-[4/5] overflow-hidden bg-black">
              <img
                src="/nova-home/ninja.webp"
                alt="Ilustração em pixel art de estatueta de ninja de manto preto com nuvens vermelhas, segurando uma kunai sobre base de pedras"
                loading="lazy"
                className="h-full w-full object-cover object-[center_22%] transition-transform duration-500 hover:scale-[1.04]"
              />
            </figure>
            <div className="px-5 py-6">
              <h3 className="text-[24px] font-semibold uppercase tracking-[0.05em] text-[#f7f1de]">
                Anime &amp; mangá
              </h3>
              <p className="mt-2 text-[16px] leading-[1.55] text-[#b3a888]">
                Ninjas, organizações de manto de nuvens vermelhas e heróis de
                shounen — o universo da nossa coleção em cartaz.
              </p>
              <div className="mb-5 mt-4 flex flex-wrap gap-2">
                {["Akatsuki", "Ninjas", "Shounen"].map((tag) => (
                  <span
                    key={tag}
                    className="border-2 border-[#3a2f14] bg-[#0d0b07] px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#ffd94d]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <a
                href="#colecoes"
                className={`inline-flex min-h-12 items-center justify-center border-2 border-[#f5b90d] bg-transparent px-5 text-sm font-bold uppercase tracking-[0.08em] text-[#ffd94d] hover:bg-[rgba(245,185,13,0.12)] ${focus}`}
              >
                Ver a coleção Akatsuki
              </a>
            </div>
          </article>
          <article className="border-2 border-[#3a2f14] bg-[#14110a]">
            <figure className="m-0 aspect-[4/5] overflow-hidden bg-black">
              <img
                src="/nova-home/warrior.webp"
                alt="Ilustração em pixel art de estatueta de guerreiro de pedra com machado, elmo de chifres e capa de pele sobre base de pedras"
                loading="lazy"
                className="h-full w-full object-cover object-[center_22%] transition-transform duration-500 hover:scale-[1.04]"
              />
            </figure>
            <div className="px-5 py-6">
              <h3 className="text-[24px] font-semibold uppercase tracking-[0.05em] text-[#f7f1de]">
                Games &amp; fantasia
              </h3>
              <p className="mt-2 text-[16px] leading-[1.55] text-[#b3a888]">
                Guerreiros, bárbaros e chefões de RPG com presença de boss final
                — pose, base e acabamento pensados peça a peça.
              </p>
              <div className="mb-5 mt-4 flex flex-wrap gap-2">
                {["Fantasia", "RPG", "Guerreiros"].map((tag) => (
                  <span
                    key={tag}
                    className="border-2 border-[#3a2f14] bg-[#0d0b07] px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#ffd94d]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <a
                href="#personagens"
                className={`inline-flex min-h-12 items-center justify-center border-2 border-[#f5b90d] bg-transparent px-5 text-sm font-bold uppercase tracking-[0.08em] text-[#ffd94d] hover:bg-[rgba(245,185,13,0.12)] ${focus}`}
              >
                Escolher um personagem
              </a>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
