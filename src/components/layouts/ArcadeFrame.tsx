/**
 * Moldura das páginas. As da loja têm topo, rodapé e fontes próprios; só as
 * ferramentas em `/admin` usam o visual anterior, com as fontes dele.
 */
import {
  type PropsWithChildren,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { Helmet } from "react-helmet-async";
import { useLocation } from "react-router-dom";
import {
  AnimatedGridBg,
  ArcadeAnimationStyles,
  ScanlineOverlay,
} from "@/components/arcade/ArcadeEffects";
import { PREVIOUS_FONTS_URL } from "@/config/previous-fonts";
import { isHomeRankRoute } from "@/config/routes";

export function ArcadeFrame({
  children,
  nav,
}: PropsWithChildren<{ nav?: ReactNode }>) {
  const { pathname } = useLocation();
  return isHomeRankRoute(pathname.replace(/\/$/, "")) ? (
    <main id="conteudo-principal">{children}</main>
  ) : (
    <ToolsFrame nav={nav}>{children}</ToolsFrame>
  );
}

function ToolsFrame({ children, nav }: PropsWithChildren<{ nav?: ReactNode }>) {
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div className="min-h-screen bg-[hsl(0,0%,5%)] text-[hsl(0,0%,98%)] relative overflow-x-hidden">
      <Helmet>
        <link rel="stylesheet" href={PREVIOUS_FONTS_URL} />
      </Helmet>
      <a
        href="#conteudo-principal"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:border focus:border-[hsl(var(--gold-accent))] focus:bg-[hsl(0,0%,5%)] focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:uppercase focus:tracking-wider focus:text-[hsl(var(--gold-accent))]"
      >
        Ir para o conteúdo
      </a>
      <ScanlineOverlay />
      <AnimatedGridBg scrollY={scrollY} />
      {nav}
      <main
        id="conteudo-principal"
        tabIndex={-1}
        className="relative z-10 outline-none"
      >
        {children}
      </main>
      <ArcadeAnimationStyles />
    </div>
  );
}
