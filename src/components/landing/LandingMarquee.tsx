// Letreiro da home — Fase 1 da evolução em fases da LandingPage
// (folha LANCAMENTO-HOME-FASES-2026-12-21).
//
// Os itens são LITERAIS, vindos de MARQUEE_ITEMS em src/pages/NovaHome.tsx,
// e foram mantidos os 6 por decisão expressa do dono (21/12/2026 ~17:41),
// incluindo "★ Ganhe TONART Coins" — ciente de que a ativação dos Coins é
// ato separado. O visual é o da landing (escuro/dourado), não o arcade da
// NovaHome: fundo hsl(0,0%,6%), texto dourado, divisor fino em gradiente
// dourado embaixo (o divisor de cima é o do próprio rodapé do hero).

export const LANDING_MARQUEE_ITEMS = [
  "★ Feito à mão",
  "★ Pintura artesanal",
  "★ Sob encomenda",
  "★ Escalas 1/6 • 1/10 • e outras",
  "★ Envio para todo o Brasil",
  "★ Ganhe TONART Coins",
];

export function LandingMarquee() {
  return (
    <>
      <div
        className="relative overflow-hidden bg-[hsl(0,0%,6%)]"
        aria-hidden="true"
      >
        <style>{`
        @keyframes landing-scrollx { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @media (prefers-reduced-motion: reduce) {
          .landing-marquee-track { animation: none !important; }
        }
      `}</style>
        <div className="landing-marquee-track flex w-max animate-[landing-scrollx_26s_linear_infinite] whitespace-nowrap py-[9px]">
          {[...LANDING_MARQUEE_ITEMS, ...LANDING_MARQUEE_ITEMS].map(
            (item, index) => (
              <span
                key={index}
                className="px-[22px] font-mono text-[11px] uppercase tracking-[0.12em] text-[hsl(var(--gold-accent))] sm:text-xs"
              >
                {item}
              </span>
            ),
          )}
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[hsl(var(--gold-accent)/0.3)] to-transparent" />
      </div>
      {/* A faixa animada é decorativa (aria-hidden); as frases da loja
          existem também nesta lista estática, só para leitores de tela —
          auditoria UI/UX item 9 (leva 2). */}
      <ul className="sr-only">
        {LANDING_MARQUEE_ITEMS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </>
  );
}
