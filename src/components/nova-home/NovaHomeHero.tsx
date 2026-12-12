import type { useArcadeSounds } from "./useArcadeSounds";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

const INSTAGRAM_URL = "https://www.instagram.com/tonecosstudios/";

/**
 * Hero da Nova Home — fiel ao concept: "PRESS START — INSERT COIN" piscando
 * no topo, título em Press Start 2P ("Sua próxima lenda começa aqui."),
 * linha pixel, lead, CTAs e as três estatísticas (2017 / 502 / BR). À
 * direita, a arte pixel do concept.
 *
 * O contador decorativo de moedas e o interruptor de áudio NÃO ficam aqui:
 * no concept eles moram no cabeçalho (NovaHomeHeader), e o hero traz só o
 * PRESS START. A tecla M continua ligando/desligando o som (useArcadeSounds).
 */
export function NovaHomeHero({
  sounds,
}: {
  sounds: ReturnType<typeof useArcadeSounds>;
}) {
  return (
    <section
      id="inicio"
      className="relative overflow-hidden border-b-2 border-[hsl(0,0%,12%)] bg-[#0d0b07]"
    >
      <div className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-5 py-12 sm:px-8 lg:min-h-[560px] lg:grid-cols-[1.05fr_0.95fr] lg:py-16">
        <div>
          <p
            className="animate-[press-start-blink_1.1s_steps(2,end)_infinite] text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e] motion-reduce:animate-none"
            style={{ fontFamily: "'Oswald', 'Inter', sans-serif" }}
          >
            ▶ Press Start — Insert Coin
          </p>

          <h1
            className="mt-6 text-[clamp(24px,3.9vw,44px)] uppercase leading-[1.5] text-[#f7f1de]"
            style={{ fontFamily: "'Press Start 2P', monospace" }}
          >
            Sua próxima
            <br />
            <span className="text-[#f5b90d] [text-shadow:4px_4px_0_#4a3403]">
              lenda
            </span>{" "}
            começa
            <br />
            aqui.
          </h1>
          <p
            className="mt-4 text-[clamp(13px,1.6vw,16px)] font-semibold uppercase leading-[1.6] tracking-[0.18em] text-[#ffd94d]"
            style={{ fontFamily: "'Oswald', 'Inter', sans-serif" }}
          >
            Estatuetas artesanais sob encomenda
          </p>
          <p className="mt-5 max-w-[34em] text-[19px] leading-[1.55] text-[#b3a888]">
            A TONART (Tonecos Studios) produz peças colecionáveis{" "}
            <strong className="font-bold text-[#f7f1de]">
              feitas à mão, uma a uma
            </strong>
            , nas escalas{" "}
            <strong className="font-bold text-[#f7f1de]">
              1/6, 1/10 e outras
            </strong>{" "}
            — do personagem que você escolher, com pintura artesanal e envio
            para todo o Brasil.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noreferrer"
              onClick={() => sounds.play("coin")}
              className={`inline-flex min-h-12 items-center gap-2 bg-[#f5b90d] px-5 text-sm font-bold uppercase tracking-[0.08em] text-[#191204] shadow-[0_5px_0_#b97e04] hover:bg-[#ffd94d] active:translate-y-1 active:shadow-[0_1px_0_#b97e04] ${focus}`}
            >
              ▶ Começar meu pedido
            </a>
            <a
              href="#colecoes"
              onClick={() => sounds.play("blip")}
              className={`inline-flex min-h-12 items-center gap-2 px-5 text-sm font-bold uppercase tracking-[0.08em] text-[#ffd94d] shadow-[inset_0_0_0_2px_#f5b90d] hover:bg-[rgba(245,185,13,0.12)] ${focus}`}
            >
              Ver coleções
            </a>
          </div>

          <div
            className="mt-11 grid w-full max-w-[540px] border-2 border-[#3a2f14] bg-[#14110a]"
            style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}
          >
            <div className="min-w-0 border-r-2 border-[#26200f] px-4 py-3">
              <p className="text-[19px] font-bold tracking-[0.06em] text-[#ffd94d]">
                2017
              </p>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#b3a888]">
                Na ativa desde
              </p>
            </div>
            <div className="min-w-0 border-r-2 border-[#26200f] px-4 py-3">
              <p className="text-[19px] font-bold tracking-[0.06em] text-[#ffd94d]">
                502
              </p>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#b3a888]">
                Pedidos catalogados
              </p>
            </div>
            <div className="min-w-0 px-4 py-3">
              <p className="text-[19px] font-bold tracking-[0.06em] text-[#ffd94d]">
                BR
              </p>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#b3a888]">
                Envio p/ todo o Brasil
              </p>
            </div>
          </div>
        </div>

        <div className="relative -mx-5 min-h-[300px] sm:mx-0 lg:min-h-[560px]">
          <img
            src="/nova-home/hero.webp"
            alt="Pixel art de estatueta artesanal de super-herói de capa azul e dourada sobre pedestal de pedra, cercada de moedas de ouro"
            className="absolute inset-0 h-full w-full object-cover object-[center_right]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(90deg,#0d0b07_0%,transparent_26%)] lg:bg-[linear-gradient(90deg,#0d0b07_0%,transparent_26%)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(0deg,#0d0b07_0%,transparent_22%)]"
          />
        </div>
      </div>
    </section>
  );
}
