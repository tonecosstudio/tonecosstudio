/**
 * MainLayout - Layout principal da aplicação
 * 
 * Responsável por renderizar header e footer fixos.
 * Todas as páginas são renderizadas dentro deste layout.
 */

import { type PropsWithChildren, type ReactNode, useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { PREVIOUS_FONTS_URL } from "@/config/previous-fonts";
import { RANK_SITE_LIVE } from "@/config/rank-routes";
import { isHomeRankRoute, PUBLIC_ROUTES } from "@/config/routes";


import { ScanlineOverlay, AnimatedGridBg, ArcadeAnimationStyles } from "@/components/arcade/ArcadeEffects";

export function ArcadeFrame({ children, nav, footer }: PropsWithChildren<{ nav: ReactNode; footer: ReactNode }>) {
  const { pathname } = useLocation();
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Páginas com visual próprio: sem scanline, grade, navegação e rodapé globais.
  const route = pathname.replace(/\/$/, "");
  if (route === PUBLIC_ROUTES.arcadeLab) return <>{children}</>;
  if (isHomeRankRoute(route)) {
    return <main id="conteudo-principal">{children}</main>;
  }

  return (
    <div className="min-h-screen bg-[hsl(0,0%,5%)] text-[hsl(0,0%,98%)] relative overflow-x-hidden">
      {RANK_SITE_LIVE && (
        <Helmet>
          <link rel="stylesheet" href={PREVIOUS_FONTS_URL} />
        </Helmet>
      )}
      <a
        href="#conteudo-principal"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:border focus:border-[hsl(var(--gold-accent))] focus:bg-[hsl(0,0%,5%)] focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:uppercase focus:tracking-wider focus:text-[hsl(var(--gold-accent))]"
      >
        Ir para o conteúdo
      </a>
      <ScanlineOverlay />
      <AnimatedGridBg scrollY={scrollY} />
      {nav}
      <main id="conteudo-principal" tabIndex={-1} className="relative z-10 outline-none">
        {children}
      </main>
      {footer}
      <ArcadeAnimationStyles />
    </div>
  );
}
