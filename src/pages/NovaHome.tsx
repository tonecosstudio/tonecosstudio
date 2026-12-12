import { useEffect, useState } from "react";
import { Page } from "@/components/layouts/Page";
import { NovaHomeHero } from "@/components/nova-home/NovaHomeHero";
import { NovaHomeShowcase } from "@/components/nova-home/NovaHomeShowcase";
import { NovaHomeHowItWorks } from "@/components/nova-home/NovaHomeHowItWorks";
import { NovaHomeUniverses } from "@/components/nova-home/NovaHomeUniverses";
import { NovaHomeAkatsuki } from "@/components/nova-home/NovaHomeAkatsuki";
import { NovaHomeCoins } from "@/components/nova-home/NovaHomeCoins";
import { NovaHomeDeliveries } from "@/components/nova-home/NovaHomeDeliveries";
import { NovaHomeTerms } from "@/components/nova-home/NovaHomeTerms";
import { NovaHomeHeader } from "@/components/nova-home/NovaHomeHeader";
import { NovaHomeFooter } from "@/components/nova-home/NovaHomeFooter";
import { useArcadeSounds } from "@/components/nova-home/useArcadeSounds";
import { useCoinsRules } from "@/hooks/useCoinsRules";
import { usePricingSettings } from "@/hooks/usePricingSettings";
import { resolveNovaHomePricing } from "@/components/nova-home/novaHomePricing";
import { PUBLIC_ROUTES } from "@/config/routes";

const DIRECT_URL = "https://ig.me/m/tonecosstudios";
const INSTAGRAM_URL = "https://www.instagram.com/tonecosstudios/";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

const MARQUEE_ITEMS = [
  "★ Feito à mão",
  "★ Pintura artesanal",
  "★ Sob encomenda",
  "★ Escalas 1/6 • 1/10 • e outras",
  "★ Envio para todo o Brasil",
  "★ Ganhe TONART Coins",
];

const HUB_CARDS = [
  {
    num: "Fase 01",
    title: "Personagens",
    text: "A vitrine arcade: 8 modelos na grade, peça em destaque com atributos, valor de referência e entrada — e os universos que mais passam pela bancada.",
    go: "Entrar na página ▸",
    href: "#personagens",
  },
  {
    num: "Fase 02",
    title: "Como funciona",
    text: "Do pedido à prateleira em 4 fases: escolha, entrada fixa via Pix, produção artesanal e o restante só com a peça pronta.",
    go: "Entrar na página ▸",
    href: "#como-funciona",
  },
  {
    num: "Fase 03",
    title: "Coleção Akatsuki",
    text: "Os 12 personagens da coleção com preço travado por peça: avulso, trimestral, semestral e a coleção completa, na escala 1/10.",
    go: "Entrar na página ▸",
    href: "#colecoes",
  },
  {
    num: "Fase 04",
    title: "Entregas",
    text: "Peças reais já nas mãos de quem encomendou, com fotos dos clientes e depoimentos de quem recebeu.",
    go: "Entrar na página ▸",
    href: "#entregas",
  },
  {
    num: "Fase 05",
    title: "TONART Coins & Níveis",
    text: "Como ganhar e usar Coins, o simulador de entrada e cashback, e os níveis de colecionador — de Entusiasta a Imortal.",
    go: "Entrar na página ▸",
    href: "#coins",
  },
  {
    num: "Sua conta",
    title: "Minha Conta",
    text: "Seu nível de colecionador, seus Coins, seus pedidos em produção e a sua coleção Akatsuki — tudo num só lugar.",
    go: "Abrir minha conta ▸",
    href: PUBLIC_ROUTES.account,
  },
  {
    num: "Direto ao ponto",
    title: "Pedir a minha",
    text: "Já sabe qual personagem você quer? Chama no direct do Instagram e a gente monta a proposta da sua peça com você.",
    go: "Abrir o Instagram ▸",
    href: INSTAGRAM_URL,
    external: true,
  },
];

/**
 * Nova Home TONART — a home principal do site (`/`).
 *
 * Ordem das seções do concept: hero, letreiro, mapa do site, vitrine,
 * universos, como funciona, coleção Akatsuki, entregas, Coins e níveis,
 * CTA final e condições recolhidas. Valores e regras continuam vindo
 * dos serviços comerciais — Supabase `system_settings` primeiro,
 * fallback local temporário com aviso quando o banco ainda não tem as
 * chaves. A Home antiga (`LandingPage`) continua disponível em `/landing`.
 */
export default function NovaHome() {
  const sounds = useArcadeSounds();
  const pricing = usePricingSettings();
  const coins = useCoinsRules();
  // Sem Supabase a leitura de preços falha: as faixas do fallback local
  // assumem (ver novaHomePricing.ts) para a tabela, os termos e o resto.
  const effectivePricing = resolveNovaHomePricing(pricing);
  const [showMobileBar, setShowMobileBar] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowMobileBar(window.scrollY > 420);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Link direto com âncora (#personagens, #coins, ...): o navegador tenta
  // rolar antes do React montar as seções, então rola de novo após montar.
  useEffect(() => {
    if (!window.location.hash) return;
    const id = window.location.hash.slice(1);
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "auto" });
    }, 300);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <Page
      title="TONART — Nova Home"
      description="Estatuetas sob encomenda, coleção Akatsuki, TONART Coins e níveis de colecionador. Escolha o personagem e peça pelo direct."
      keywords={[
        "tonart",
        "estatuetas",
        "colecionáveis",
        "akatsuki",
        "coins",
        "sob encomenda",
      ]}
    >
      <style>{`
        @keyframes nova-scrollx { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes nova-coin-pop { 0% { transform: translateY(0) scale(1); } 40% { transform: translateY(-7px) scale(1.15); } 100% { transform: translateY(0) scale(1); } }
        @keyframes nova-coin-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
        @keyframes nova-bob { from { margin-top: 0; } to { margin-top: 4px; } }
        .nova-terms summary .nova-terms-sign::before { content: "+"; }
        .nova-terms[open] summary .nova-terms-sign::before { content: "–"; }
        /* Grades com 3 colunas não podem usar o utilitário .grid-cols-3:
           o CSS global da home antiga (styles/landing-page.css, importado
           em main.tsx) força .grid-cols-3 para 1fr até 768px. Estas classes
           próprias definem as colunas por breakpoint sem depender dele. */
        .nova-showcase-tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .nova-levels-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .nova-deliveries-stats { grid-template-columns: repeat(1, minmax(0, 1fr)); }
        @media (min-width: 640px) {
          .nova-showcase-tiles { grid-template-columns: repeat(4, minmax(0, 1fr)); }
          .nova-levels-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .nova-deliveries-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        @media (min-width: 1024px) {
          .nova-showcase-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .nova-levels-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
        }
        @media (max-width: 960px) {
          .nova-mbar { display: block; }
          /* O padding abre espaço para a barra mobile; sem o fundo escuro
             no body, a faixa abaixo do rodapé ficava branca. */
          body { padding-bottom: 64px; background: #070604; }
        }
        @media (prefers-reduced-motion: reduce) {
          .nova-marquee-track, .nova-coin-big { animation: none !important; }
        }
      `}</style>

      <NovaHomeHeader sounds={sounds} />

      <NovaHomeHero sounds={sounds} />

      <div
        className="overflow-hidden border-b-[3px] border-[#191204] bg-[#f5b90d] text-[#191204]"
        aria-hidden="true"
      >
        <div className="nova-marquee-track flex w-max animate-[nova-scrollx_26s_linear_infinite] whitespace-nowrap py-[9px]">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, index) => (
            <span
              key={index}
              className="px-[22px] text-[12px] font-bold uppercase tracking-[0.12em]"
            >
              {item}
            </span>
          ))}
        </div>
      </div>

      <section
        id="mapa"
        aria-label="Mapa do site"
        className="px-5 py-14 sm:px-8 sm:py-20"
      >
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 max-w-[720px]">
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
              // Site map
            </p>
            <h2
              className="mt-4 text-[clamp(17px,2.7vw,28px)] uppercase leading-[1.6] text-[#f7f1de]"
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              Um site,{" "}
              <span className="text-[#f5b90d] [text-shadow:3px_3px_0_#4a3403]">
                várias fases
              </span>
            </h2>
            <p className="mt-3 text-[18px] leading-[1.55] text-[#b3a888]">
              Cada assunto da TONART tem a sua própria página. Escolha a fase e
              entre — a navegação no topo leva você para qualquer uma delas, a
              qualquer momento.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {HUB_CARDS.map((card) => (
              <a
                key={card.title}
                href={card.href}
                {...(card.external
                  ? { target: "_blank", rel: "noreferrer" }
                  : {})}
                onClick={() => sounds.play("blip")}
                className={`relative flex flex-col border-2 border-[#3a2f14] bg-[#14110a] px-5 pb-6 pt-6 hover:border-[#f5b90d] ${focus}`}
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 right-0 top-0 h-[6px] bg-[repeating-linear-gradient(90deg,#f5b90d_0_14px,transparent_14px_22px)] opacity-85"
                />
                <span className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
                  {card.num}
                </span>
                <h3 className="mt-4 text-[22px] font-semibold uppercase tracking-[0.04em] text-[#f7f1de]">
                  {card.title}
                </h3>
                <p className="mb-5 mt-2 text-[16px] leading-[1.55] text-[#b3a888]">
                  {card.text}
                </p>
                <span className="mt-auto text-[14px] font-bold uppercase tracking-[0.1em] text-[#ffd94d]">
                  {card.go}
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <NovaHomeShowcase sounds={sounds} />
      <NovaHomeUniverses />
      <NovaHomeHowItWorks depositTiers={effectivePricing?.depositTiers} />
      <NovaHomeAkatsuki sounds={sounds} />
      <NovaHomeDeliveries sounds={sounds} />
      <NovaHomeCoins sounds={sounds} />

      <section className="px-5 py-20 text-center sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div
            aria-hidden="true"
            className="nova-coin-big mx-auto mb-7 flex h-16 w-16 animate-[nova-coin-bob_2.2s_ease-in-out_infinite] items-center justify-center rounded-full border-4 border-[#b97e04] bg-[radial-gradient(circle_at_35%_35%,#ffd94d,#f5b90d_55%,#b97e04)] text-[26px] font-bold text-[#191204]"
          >
            T
          </div>
          <h2
            className="text-[clamp(18px,3.2vw,32px)] uppercase leading-[1.6] text-[#f7f1de]"
            style={{ fontFamily: "'Press Start 2P', monospace" }}
          >
            Pronto para dar
            <br />
            <span className="text-[#f5b90d] [text-shadow:3px_3px_0_#4a3403]">
              start
            </span>{" "}
            na sua coleção?
          </h2>
          <p className="mx-auto mb-8 mt-4 max-w-[36em] text-[18px] leading-[1.55] text-[#b3a888]">
            Conta pra gente qual personagem você quer ver na sua prateleira. A
            proposta, a escala e o prazo a gente monta com você no direct.
          </p>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noreferrer"
            onClick={() => sounds.play("coin")}
            className={`inline-flex min-h-12 items-center gap-2 bg-[#f5b90d] px-5 text-sm font-bold uppercase tracking-[0.08em] text-[#191204] shadow-[0_5px_0_#b97e04] hover:bg-[#ffd94d] active:translate-y-1 active:shadow-[0_1px_0_#b97e04] ${focus}`}
          >
            ▶ Chamar no Instagram
          </a>
        </div>
      </section>

      <NovaHomeTerms pricing={effectivePricing} coins={coins.data} />

      <NovaHomeFooter />

      <div
        className={`nova-mbar fixed bottom-0 left-0 right-0 z-[55] hidden border-t-[3px] border-[#f5b90d] bg-[rgba(7,6,4,0.96)] px-2 pb-[calc(6px+env(safe-area-inset-bottom))] pt-[6px] transition-transform duration-200 ${
          showMobileBar ? "translate-y-0" : "translate-y-[110%]"
        }`}
        aria-label="Ações rápidas"
      >
        <nav className="mx-auto grid max-w-[560px] grid-cols-[1fr_1fr_1fr_1fr_1.5fr] gap-1.5">
          <a
            href="#personagens"
            className="flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap border-2 border-[#3a2f14] bg-[#14110a] px-1 text-center text-[11px] font-bold uppercase tracking-[0.04em] text-[#f7f1de]"
          >
            Personagens
          </a>
          <a
            href="#entregas"
            className="flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap border-2 border-[#3a2f14] bg-[#14110a] px-1 text-center text-[11px] font-bold uppercase tracking-[0.04em] text-[#f7f1de]"
          >
            Entregas
          </a>
          <a
            href="#coins"
            className="flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap border-2 border-[#3a2f14] bg-[#14110a] px-1 text-center text-[11px] font-bold uppercase tracking-[0.04em] text-[#f7f1de]"
          >
            Coins
          </a>
          <a
            href={PUBLIC_ROUTES.account}
            className="flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap border-2 border-[#3a2f14] bg-[#14110a] px-1 text-center text-[11px] font-bold uppercase tracking-[0.04em] text-[#f7f1de]"
          >
            Conta
          </a>
          <a
            href={DIRECT_URL}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap border-2 border-[#f5b90d] bg-[#f5b90d] px-1 text-center text-[11px] font-bold uppercase tracking-[0.04em] text-[#191204] shadow-[0_3px_0_#b97e04]"
          >
            Pedir ▸
          </a>
        </nav>
      </div>
    </Page>
  );
}
