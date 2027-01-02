import { useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, RefreshCw, Store, UserRound, X } from "lucide-react";
import { Page } from "@/components/layouts/Page";
import { BRAND_SHORT_NAME } from "@/config/brand";
import { PUBLIC_ROUTES } from "@/config/routes";
import type { Desk } from "@/hooks/useDesk";
import type { DeskCustomers } from "@/hooks/useDeskCustomers";
import "../home-rank.css";
import "../rank-pages.css";
import { AdminSearch } from "./AdminSearch";
import {
  adminPath,
  SECTION_GROUPS,
  SECTION_ORDER,
  SECTIONS,
  type AdminSection,
} from "./sections";

type Counts = Partial<Record<AdminSection, number>>;
const TABS: AdminSection[] = ["hoje", "pedidos", "clientes", "catalogo"];

function SectionLink({
  section,
  current,
  count,
}: {
  section: AdminSection;
  current: boolean;
  count?: number;
}) {
  const { icon: Icon, label } = SECTIONS[section];
  return (
    <Link to={adminPath(section)} aria-current={current ? "page" : undefined}>
      <Icon size={20} aria-hidden="true" />
      <span>{label}</span>
      {count ? <b>{count}</b> : null}
    </Link>
  );
}

function Sections({
  section,
  counts,
}: {
  section: AdminSection;
  counts: Counts;
}) {
  return (
    <>
      {SECTION_GROUPS.map((group) => (
        <div key={group} role="group" aria-label={group}>
          <p aria-hidden="true">{group}</p>
          {SECTION_ORDER.filter((key) => SECTIONS[key].group === group).map(
            (key) => (
              <SectionLink
                key={key}
                section={key}
                current={key === section}
                count={counts[key]}
              />
            ),
          )}
        </div>
      ))}
      <div className="ad-exit">
        <Link to={PUBLIC_ROUTES.homeRank}>
          <Store size={20} aria-hidden="true" />
          <span>Ver a loja</span>
        </Link>
        <Link to={PUBLIC_ROUTES.homeRankAccount}>
          <UserRound size={20} aria-hidden="true" />
          <span>Minha conta</span>
        </Link>
      </div>
    </>
  );
}

/** Moldura do painel: menu ao lado no computador e embaixo no celular, sem o topo e o rodapé da loja. */
export function AdminShell({
  section,
  title,
  desk,
  customers,
  counts,
  children,
}: {
  section: AdminSection;
  title: string;
  desk: Desk;
  customers: DeskCustomers;
  counts: Counts;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const menu = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    menu.current?.close();
    window.scrollTo(0, 0);
  }, [pathname]);
  const loading = desk.orders.isFetching || customers.query.isFetching;
  const at = desk.orders.dataUpdatedAt;
  return (
    <Page title={title} description="Administração da Tonart." noindex>
      <div className="hr ad-shell" data-rank="S">
        <a className="ad-skip" href="#painel">
          Pular para o conteúdo
        </a>
        <aside className="ad-side" aria-label="Menu do painel">
          <Link
            className="hr-logo"
            to={PUBLIC_ROUTES.homeRankAdmin}
            aria-label={`Painel ${BRAND_SHORT_NAME}`}
          >
            {BRAND_SHORT_NAME}
          </Link>
          <nav aria-label="Painel">
            <Sections section={section} counts={counts} />
          </nav>
          {desk.example && <p className="ac-demo">Dados de exemplo</p>}
        </aside>
        <div className="ad-body">
          <header className="ad-bar">
            <Link
              className="hr-logo"
              to={PUBLIC_ROUTES.homeRankAdmin}
              aria-label={`Painel ${BRAND_SHORT_NAME}`}
            >
              {BRAND_SHORT_NAME}
            </Link>
            <AdminSearch desk={desk} customers={customers} />
            <button
              type="button"
              className="ad-sync"
              disabled={loading}
              onClick={() => void desk.refresh()}
            >
              <RefreshCw size={18} strokeWidth={2.5} aria-hidden="true" />
              <span>
                {loading
                  ? "Atualizando…"
                  : at
                    ? `Atualizado às ${new Date(at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                    : "Atualizar"}
              </span>
            </button>
          </header>
          <main id="painel" className="ac ad" tabIndex={-1}>
            <div className="ac-main">{children}</div>
          </main>
        </div>
        <nav className="ad-tabs" aria-label="Atalhos do painel">
          {TABS.map((key) => (
            <SectionLink
              key={key}
              section={key}
              current={key === section}
              count={counts[key]}
            />
          ))}
          <button
            type="button"
            aria-haspopup="dialog"
            data-current={!TABS.includes(section)}
            onClick={() => menu.current?.showModal()}
          >
            <Menu size={20} aria-hidden="true" />
            <span>Mais</span>
          </button>
        </nav>
        <dialog ref={menu} className="ad-menu" aria-label="Todas as telas">
          <button type="button" onClick={() => menu.current?.close()}>
            <X size={24} aria-hidden="true" />
            Fechar
          </button>
          <nav
            aria-label="Todas as telas"
            onClick={() => menu.current?.close()}
          >
            <Sections section={section} counts={counts} />
          </nav>
        </dialog>
      </div>
    </Page>
  );
}
