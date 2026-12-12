/** Shared frame preserves one canonical visual layout for public/commercial modes. */
import type { PropsWithChildren } from "react";
import { useLocation } from "react-router-dom";
import { ArcadeFrame } from "./ArcadeFrame";
import { ArcadeNav } from "@/components/arcade/ArcadeNav";
import { ArcadeFooter } from "@/components/arcade/ArcadeFooter";
import { isNovaHomeRoute } from "@/config/routes";

/**
 * Nas rotas da Nova Home (/, /minha-conta e os legados /nova-home*), a
 * página renderiza o próprio chrome do concept (NovaHomeHeader/Footer):
 * o shell global não renderiza a navegação/rodapé do catálogo ali — um
 * só chrome por rota. Nas demais rotas, o chrome global continua igual.
 */
export function MainLayout({ children }: PropsWithChildren) {
  const { pathname } = useLocation();
  const isNovaHome = isNovaHomeRoute(pathname);
  return (
    <ArcadeFrame
      nav={isNovaHome ? null : <ArcadeNav />}
      footer={isNovaHome ? null : <ArcadeFooter />}
    >
      {children}
    </ArcadeFrame>
  );
}
