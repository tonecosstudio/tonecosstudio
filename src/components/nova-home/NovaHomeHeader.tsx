import { useState } from "react";
import type { useArcadeSounds } from "./useArcadeSounds";

const INSTAGRAM_URL = "https://www.instagram.com/tonecosstudios/";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

const condensed = "'Oswald', 'Inter', sans-serif";

/**
 * HUD da Nova Home — o cabeçalho do concept, fiel ao space: logo TON ART,
 * navegação das seções, contador decorativo de moedas, interruptor de áudio
 * e o botão "Pedir a minha".
 *
 * Ele SUBSTITUI a navegação global do catálogo nas rotas /nova-home* (a
 * PublicSiteApp não renderiza ArcadeNavView ali): "Catálogo em organização"
 * e "A identificar" são navegação interna do acervo, não do concept — e o
 * rodapé global ("Atendimento em preparação. Esta prévia não recebe
 * solicitações.") contradizia os CTAs da página.
 *
 * O contador e o áudio moravam no hero; vieram para cá porque no concept
 * eles ficam no cabeçalho, e o hero traz só o "PRESS START — INSERT COIN".
 *
 * Os links de seção usam âncora na /nova-home; na /nova-home/minha-conta
 * apontam para /nova-home#seção (sectionBase="/nova-home").
 */
export function NovaHomeHeader({
  sounds,
  sectionBase = "",
}: {
  sounds: ReturnType<typeof useArcadeSounds>;
  sectionBase?: string;
}) {
  const [coins, setCoins] = useState(0);
  const [coinPop, setCoinPop] = useState(false);

  const collectCoin = () => {
    setCoins((current) => current + 1);
    setCoinPop(false);
    requestAnimationFrame(() => setCoinPop(true));
    sounds.play("coin");
  };

  const homeHref = sectionBase ? sectionBase : "#inicio";
  const section = (id: string) => `${sectionBase}#${id}`;
  const links = [
    { label: "Início", href: homeHref },
    { label: "Personagens", href: section("personagens") },
    { label: "Como funciona", href: section("como-funciona") },
    { label: "Coleções", href: section("colecoes") },
    { label: "Entregas", href: section("entregas") },
    { label: "Coins & Níveis", href: section("coins") },
  ];

  return (
    <header className="sticky top-0 z-50 border-b-[3px] border-[#f5b90d] bg-[rgba(7,6,4,0.92)] backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-[18px] gap-y-2 px-5 py-[10px] sm:px-8">
        <a
          href={homeHref}
          onClick={() => sounds.play("blip")}
          aria-label="TONART — voltar ao início da nova home"
          className={`inline-flex shrink-0 flex-col items-start justify-center ${focus}`}
          style={{ fontFamily: condensed }}
        >
          <span className="text-[30px] font-bold leading-none tracking-[0.14em] text-[#f7f1de]">
            TON<span className="text-[#f5b90d]">ART</span>
          </span>
          <span className="mt-[5px] text-[9px] font-semibold uppercase leading-none tracking-[0.18em] text-[#b3a888]">
            Tonecos Studios
          </span>
        </a>

        <nav
          aria-label="Navegação principal"
          className="order-3 flex w-full flex-wrap gap-1 lg:order-none lg:ml-auto lg:w-auto"
        >
          {links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              onClick={() => sounds.play("blip")}
              style={{ fontFamily: condensed }}
              className={`inline-flex min-h-11 items-center px-3 py-[10px] text-[14px] font-semibold uppercase tracking-[0.12em] text-[#f7f1de] hover:bg-[#14110a] hover:text-[#ffd94d] ${focus}`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <button
            type="button"
            onClick={collectCoin}
            aria-label="Contador decorativo de moedas — não é saldo de TONART Coins"
            title="Contador decorativo — não é saldo de TONART Coins"
            className={`inline-flex min-h-11 items-center gap-2 border border-[#3a2f14] bg-[#14110a] px-3 text-[13px] font-bold tracking-[0.08em] text-[#ffd94d] hover:border-[hsl(var(--gold-accent))] ${focus}`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-[18px] w-[18px] rounded-full border-2 border-[#b97e04] bg-[radial-gradient(circle_at_35%_35%,#ffd94d,#f5b90d_55%,#b97e04)] ${coinPop ? "animate-[nova-coin-pop_0.35s_steps(3)_1]" : ""}`}
            />
            <span aria-hidden="true">× {String(coins).padStart(2, "0")}</span>
            <span className="max-w-[86px] text-left text-[10px] font-semibold leading-tight text-[#b3a888]">
              decorativo · não é saldo
            </span>
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={sounds.enabled}
            onClick={sounds.toggle}
            aria-label="Ativar ou desativar o áudio dos efeitos sonoros"
            title="Ativar / desativar o áudio (tecla M)"
            className={`inline-flex min-h-11 items-center gap-2 border border-[#3a2f14] bg-[#14110a] px-3 text-[11px] font-bold uppercase tracking-[0.14em] shadow-[0_3px_0_#000] hover:border-[hsl(var(--gold-accent))] ${focus} ${
              sounds.enabled ? "text-[#ffd94d]" : "text-[#b3a888]"
            }`}
          >
            <span>Áudio</span>
            <span
              aria-hidden="true"
              className="relative h-[18px] w-[38px] flex-none border-2 border-black bg-[#050403] shadow-[inset_0_0_0_1px_#3a2f14]"
            >
              <span
                className={`absolute top-[1px] h-[12px] w-[14px] transition-[left] duration-100 ${
                  sounds.enabled
                    ? "left-[19px] bg-[#f5b90d] shadow-[inset_0_-3px_0_#b97e04]"
                    : "left-[1px] bg-[#55504a] shadow-[inset_0_-3px_0_#33302a]"
                }`}
              />
            </span>
            <span
              className={`min-w-16 text-left ${sounds.enabled ? "text-[#51e07a]" : "text-[#e2483d]"}`}
            >
              {sounds.enabled ? "Ligado" : "Desligado"}
            </span>
          </button>
        </div>

        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noreferrer"
          onClick={() => sounds.play("coin")}
          style={{ fontFamily: condensed }}
          className={`inline-flex min-h-11 items-center bg-[#f5b90d] px-[14px] text-[12px] font-bold uppercase tracking-[0.08em] text-[#191204] shadow-[0_5px_0_#b97e04] hover:bg-[#ffd94d] active:translate-y-1 active:shadow-[0_1px_0_#b97e04] ${focus}`}
        >
          Pedir a minha
        </a>
      </div>
    </header>
  );
}
