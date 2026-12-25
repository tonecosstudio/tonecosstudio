import { lazy, Suspense, type ComponentType } from "react";
import { Link, Navigate } from "react-router-dom";
import { homeRankAdminToolPath } from "@/config/routes";
import type { RankLetter } from "@/services/collector/rank-points";
import { adminPath } from "./sections";

type Tool = {
  id: string;
  label: string;
  intro: string;
  rank: RankLetter;
  view: ComponentType;
};

/** Ferramentas de uso eventual. Cada uma só é baixada quando abre. */
const TOOLS: Tool[] = [
  {
    id: "telegram",
    label: "Rascunhos do Telegram",
    intro: "Revise o que chegou dos estúdios antes de ir para o catálogo.",
    rank: "C",
    view: lazy(() => import("@/pages/commercial/TonartTelegramDrafts")),
  },
  {
    id: "fotos",
    label: "Revisão de fotos",
    intro: "Confira nome, série e fotos dos modelos do acervo.",
    rank: "D",
    view: lazy(() => import("@/pages/commercial/TonartAdminCatalogReview")),
  },
  {
    id: "ofertas",
    label: "Ofertas",
    intro: "Monte ofertas com escala, acabamento e frete definidos.",
    rank: "A",
    view: lazy(() => import("@/pages/commercial/TonartCommercialOffersAdmin")),
  },
  {
    id: "black-friday",
    label: "Black Friday",
    intro: "Fotos escolhidas para a campanha, prontas para exportar.",
    rank: "S",
    view: lazy(() => import("@/pages/commercial/TonartPromotionSelection")),
  },
];

export function ToolsDesk() {
  return (
    <ul className="ad-toolbox">
      {TOOLS.map((tool) => (
        <li key={tool.id} data-rank={tool.rank}>
          <Link to={homeRankAdminToolPath(tool.id)}>
            <strong>{tool.label}</strong>
            <span>{tool.intro}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function DeskTool({ id }: { id: string }) {
  const tool = TOOLS.find((item) => item.id === id);
  if (!tool) return <Navigate to={adminPath("ferramentas")} replace />;
  const View = tool.view;
  return (
    <>
      <header className="ac-title">
        <Link className="hr-link hr-back" to={adminPath("ferramentas")}>
          Voltar para ferramentas
        </Link>
        <h1>{tool.label}</h1>
        <p>{tool.intro}</p>
      </header>
      <div className="ad-tool">
        <Suspense fallback={<p role="status">Abrindo…</p>}>
          <View />
        </Suspense>
      </div>
    </>
  );
}
