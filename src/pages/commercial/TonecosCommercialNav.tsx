/** Topo das ferramentas em `/admin`, com a volta para o painel e a loja. */
import { NavLink } from "react-router-dom";
import { BRAND_SHORT_NAME } from "@/config/brand";
import { PUBLIC_ROUTES, TONECOS_COMMERCIAL_ROUTES } from "@/config/routes";

const LINKS = [
  { to: PUBLIC_ROUTES.homeRankAdmin, label: "Painel" },
  { to: TONECOS_COMMERCIAL_ROUTES.adminHome, label: "Ferramentas" },
  { to: PUBLIC_ROUTES.homeRank, label: "Ver a loja" },
];

export default function TonecosCommercialNav() {
  return (
    <nav
      aria-label="Administração"
      className="sticky top-0 z-40 border-b border-white/10 bg-[hsl(0,0%,5%)]/95 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 px-4 py-2 sm:px-6">
        <span className="text-xl font-black tracking-widest text-[hsl(var(--gold-accent))]">
          {BRAND_SHORT_NAME}
        </span>
        <div className="flex flex-wrap items-center gap-x-5">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end
              className="inline-flex min-h-11 items-center text-sm text-white/75 hover:text-[hsl(var(--gold-accent))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 aria-[current=page]:text-[hsl(var(--gold-accent))]"
            >
              {link.label}
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  );
}
