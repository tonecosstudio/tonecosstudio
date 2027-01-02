import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Page } from "@/components/layouts/Page";
import { Bell, Heart, Search } from "lucide-react";
import {
  BRAND_NAME,
  BRAND_SHORT_NAME,
  BRAND_STUDIO_LABEL,
  MAKER_NAME,
} from "@/config/brand";
import { CONTACT } from "@/config/constants";
import { PUBLIC_ROUTES } from "@/config/routes";
import { useCollectorSession } from "@/hooks/useCollectorSession";
import { useNotices } from "@/hooks/useNotices";
import type { RankLetter } from "@/services/collector/rank-points";
import { useCatalogBrowsing } from "@/services/catalog/catalog-browsing-context";
import { rankAccountsOpen } from "./access";
import { openQuickSearch, QuickSearch } from "./QuickSearch";
import { useWishes } from "./wishes";
import "./home-rank.css";
import "./rank-pages.css";

const NAV = [
  { to: PUBLIC_ROUTES.homeRankCatalog, label: "Catálogo" },
  { to: PUBLIC_ROUTES.homeRankCollections, label: "Coleções" },
  { to: PUBLIC_ROUTES.homeRankHow, label: "Como funciona" },
];

/** Topo, rodapé e cor de rank comuns a todas as páginas da nova identidade. */
export function RankChrome({
  rank,
  title,
  description,
  signedIn: known = false,
  inAccount = false,
  image,
  url,
  type,
  noindex,
  children,
}: {
  rank: RankLetter;
  title: string;
  description: string;
  signedIn?: boolean;
  /** A conta fica fora do Google. */
  inAccount?: boolean;
  /** Dados que o Google e as redes leem; sem eles, valem os da página. */
  image?: string;
  url?: string;
  type?: "website" | "product";
  noindex?: boolean;
  children: ReactNode;
}) {
  const { pathname, hash } = useLocation();
  const chosen = useCatalogBrowsing().selectedModels.length;
  const wishes = useWishes().length;
  // Nas páginas abertas o topo também reconhece quem já entrou.
  const accounts = rankAccountsOpen();
  const session = useCollectorSession(accounts && !known);
  const signedIn = known || Boolean(session.data);
  const { unread } = useNotices(accounts && signedIn);
  const [menuOpen, setMenuOpen] = useState(false);
  /** Marca no menu onde a pessoa está, também nas páginas de dentro. */
  const here = (path: string) =>
    pathname === path
      ? "page"
      : pathname.startsWith(`${path}/`)
        ? "true"
        : undefined;

  useEffect(() => setMenuOpen(false), [pathname, hash]);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [menuOpen]);
  // O roteador não rola até a âncora ao chegar de outra página.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [pathname, hash]);

  return (
    <Page
      title={title}
      description={description}
      image={image}
      url={url}
      type={type}
      noindex={noindex || inAccount}
    >
      <div className="hr" data-rank={rank}>
        <a className="hr-skip" href="#conteudo-principal">
          Pular para o conteúdo
        </a>
        <header className="hr-header">
          <div className="hr-wrap">
            <Link className="hr-logo" to={PUBLIC_ROUTES.homeRank}>
              {BRAND_SHORT_NAME} <span>{BRAND_STUDIO_LABEL}</span>{" "}
              <small>by {MAKER_NAME}</small>
            </Link>
            <nav
              id="hr-nav"
              aria-label="Navegação principal"
              data-open={menuOpen}
              // Tocar na página em que já se está não muda o endereço.
              onClick={() => setMenuOpen(false)}
            >
              {NAV.map((item) => (
                <Link key={item.to} to={item.to} aria-current={here(item.to)}>
                  {item.label}
                </Link>
              ))}
              <Link
                className="hr-nav-wide"
                to={`${PUBLIC_ROUTES.homeRank}#ranks`}
              >
                Ranks
              </Link>
              {accounts && (
                <Link
                  to={
                    signedIn
                      ? PUBLIC_ROUTES.homeRankAccount
                      : PUBLIC_ROUTES.homeRankAccess
                  }
                  aria-current={here(
                    signedIn
                      ? PUBLIC_ROUTES.homeRankAccount
                      : PUBLIC_ROUTES.homeRankAccess,
                  )}
                >
                  {signedIn ? "Minha conta" : "Entrar"}
                </Link>
              )}
              {/* Só no menu do celular; no computador estes ficam no rodapé. */}
              <div className="hr-nav-more">
                <Link to={`${PUBLIC_ROUTES.homeRank}#entregas`}>
                  Peças entregues
                </Link>
                <Link to={PUBLIC_ROUTES.homeRankWishes}>Lista de desejos</Link>
                <Link to={PUBLIC_ROUTES.homeRankContact}>Contato</Link>
              </div>
              <Link className="hr-button" to={PUBLIC_ROUTES.homeRankQuote}>
                Pedir orçamento{chosen > 0 ? ` (${chosen})` : ""}
              </Link>
            </nav>
            <div className="hr-tools">
              <button
                type="button"
                aria-label="Buscar no catálogo"
                title="Buscar (Ctrl+K)"
                onClick={openQuickSearch}
              >
                <Search size={24} strokeWidth={2.5} aria-hidden="true" />
              </button>
              {accounts && signedIn && (
                <Link
                  to={`${PUBLIC_ROUTES.homeRankAccount}/avisos`}
                  aria-label={
                    unread === 0
                      ? "Avisos"
                      : `Avisos, ${unread} ${unread === 1 ? "novo" : "novos"}`
                  }
                >
                  <Bell size={24} strokeWidth={2.5} aria-hidden="true" />
                  {unread > 0 && <b aria-hidden="true">{unread}</b>}
                </Link>
              )}
              <Link
                className="hr-tool-wish"
                to={PUBLIC_ROUTES.homeRankWishes}
                aria-label={`Lista de desejos, ${wishes} ${wishes === 1 ? "peça" : "peças"}`}
              >
                <Heart size={24} strokeWidth={2.5} aria-hidden="true" />
                {wishes > 0 && <b aria-hidden="true">{wishes}</b>}
              </Link>
              <button
                type="button"
                className="hr-menu"
                aria-expanded={menuOpen}
                aria-controls="hr-nav"
                onClick={() => setMenuOpen((open) => !open)}
              >
                {menuOpen ? "Fechar" : "Menu"}
              </button>
            </div>
          </div>
        </header>
        <QuickSearch />
        <main id="conteudo-principal" tabIndex={-1}>
          {children}
        </main>
        <footer className="hr-footer">
          <div className="hr-wrap">
            <div>
              <strong className="hr-logo">
                {BRAND_SHORT_NAME} <span>{BRAND_STUDIO_LABEL}</span>{" "}
                <small>by {MAKER_NAME}</small>
              </strong>
              <p>
                Estatuetas colecionáveis sob encomenda, fabricadas e pintadas à
                mão pela {MAKER_NAME}, uma a uma. {CONTACT.CITY}.
              </p>
              <a
                className="hr-link"
                href="https://www.instagram.com/tonecosstudios/"
                target="_blank"
                rel="noreferrer"
              >
                @tonecosstudios
              </a>
              {CONTACT.CONTACT_EMAIL && (
                <a
                  className="hr-link"
                  href={`mailto:${CONTACT.CONTACT_EMAIL}`}
                >
                  {CONTACT.CONTACT_EMAIL}
                </a>
              )}
            </div>
            <nav aria-label="Comprar">
              <h2>Comprar</h2>
              <Link to={PUBLIC_ROUTES.homeRankCatalog}>Catálogo</Link>
              <Link to={PUBLIC_ROUTES.homeRankCollections}>Coleções</Link>
              <Link to={PUBLIC_ROUTES.homeRankQuote}>Pedir orçamento</Link>
              <Link to={PUBLIC_ROUTES.homeRankWishes}>Lista de desejos</Link>
            </nav>
            <nav aria-label="Colecionador">
              <h2>Colecionador</h2>
              <Link to={`${PUBLIC_ROUTES.homeRank}#ranks`}>
                Como subir de rank
              </Link>
              <Link to={`${PUBLIC_ROUTES.homeRank}#coins`}>Coins</Link>
              <Link to={`${PUBLIC_ROUTES.homeRank}#ja-sou-cliente`}>
                Já sou cliente
              </Link>
              <Link to={`${PUBLIC_ROUTES.homeRank}#entregas`}>
                Peças entregues
              </Link>
            </nav>
            <nav aria-label="Ajuda">
              <h2>Ajuda</h2>
              <Link to={PUBLIC_ROUTES.homeRankHow}>Como funciona</Link>
              <Link to={PUBLIC_ROUTES.homeRankContact}>Contato</Link>
              <Link to={PUBLIC_ROUTES.homeRankTerms}>Termos</Link>
              <Link to={PUBLIC_ROUTES.homeRankPrivacy}>Privacidade</Link>
            </nav>
            <p className="hr-footer-end">
              © {new Date().getFullYear()} {BRAND_NAME}. Fabricação:{" "}
              {MAKER_NAME}.
            </p>
          </div>
        </footer>
      </div>
    </Page>
  );
}
