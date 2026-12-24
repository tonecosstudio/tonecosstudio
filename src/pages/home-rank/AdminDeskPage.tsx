import { useEffect, useRef, type ReactNode } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Boxes, Calculator, ClipboardCheck, Coins, Gauge, Layers, Package, SlidersHorizontal, UserRound, UsersRound, Wrench, type LucideIcon } from "lucide-react";
import { CalculatorDesk } from "@/components/home-rank/admin/CalculatorDesk";
import { CatalogDesk } from "@/components/home-rank/admin/CatalogDesk";
import { CoinsDesk } from "@/components/home-rank/admin/CoinsDesk";
import { CollectionEditor } from "@/components/home-rank/admin/CollectionEditor";
import { CollectionsDesk } from "@/components/home-rank/admin/CollectionsDesk";
import { CustomersDesk } from "@/components/home-rank/admin/CustomersDesk";
import { OrderDesk } from "@/components/home-rank/admin/OrderDesk";
import { OrdersBoard } from "@/components/home-rank/admin/OrdersBoard";
import { RecordsDesk } from "@/components/home-rank/admin/RecordsDesk";
import { RulesDesk } from "@/components/home-rank/admin/RulesDesk";
import { adminPath, type AdminSection } from "@/components/home-rank/admin/sections";
import { DeskTool, ToolsDesk } from "@/components/home-rank/admin/ToolsDesk";
import { TodayPanel } from "@/components/home-rank/admin/TodayPanel";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { PUBLIC_ROUTES } from "@/config/routes";
import { useDesk, type Desk } from "@/hooks/useDesk";
import { LANES, laneOf } from "@/services/admin/desk/order-lanes";
import "@/components/home-rank/account/account.css";
import "@/components/home-rank/admin/admin.css";

const SECTIONS: Record<AdminSection, { label: string; intro: string; icon: LucideIcon; view: (desk: Desk) => ReactNode }> = {
  hoje: { label: "Hoje", intro: "", icon: Gauge, view: (desk) => <TodayPanel desk={desk} /> },
  pedidos: { label: "Pedidos", intro: "Do orçamento à entrega. Quem espera há mais tempo aparece primeiro.", icon: Package, view: (desk) => <OrdersBoard desk={desk} /> },
  catalogo: { label: "Catálogo", intro: "Encontre, oculte, corrija o nome ou destaque qualquer modelo.", icon: Boxes, view: () => <CatalogDesk /> },
  colecoes: { label: "Coleções", intro: "Escolha os personagens, o mês de cada um e acompanhe as entregas.", icon: Layers, view: () => <CollectionsDesk /> },
  clientes: { label: "Clientes", intro: "Contato, rank, pedidos e Coins de cada pessoa.", icon: UsersRound, view: (desk) => <CustomersDesk desk={desk} /> },
  coins: { label: "Coins", intro: "Tudo que entrou e saiu, e créditos manuais.", icon: Coins, view: (desk) => <CoinsDesk desk={desk} /> },
  registros: { label: "Registros", intro: "Peças de clientes antigos e pedidos de coleção.", icon: ClipboardCheck, view: (desk) => <RecordsDesk desk={desk} /> },
  calculadora: { label: "Calculadora", intro: "Do preço no Pix para o cartão, parcela por parcela.", icon: Calculator, view: () => <CalculatorDesk /> },
  ferramentas: { label: "Ferramentas", intro: "Trabalhos de catálogo e de campanha que não são do dia a dia.", icon: Wrench, view: () => <ToolsDesk /> },
  regras: { label: "Regras", intro: "Entrada, Coins, ranks e coleções. Vale para o site inteiro.", icon: SlidersHorizontal, view: () => <RulesDesk /> },
};
const ORDER = Object.keys(SECTIONS) as AdminSection[];

/** Painel do admin. A rota já passa pelo portão; o banco confere de novo em cada ação. */
export default function AdminDeskPage() {
  const { secao, pedido, colecao, ferramenta } = useParams<{ secao?: string; pedido?: string; colecao?: string; ferramenta?: string }>();
  const section = (pedido ? "pedidos" : colecao ? "colecoes" : ferramenta ? "ferramentas" : (secao ?? "hoje")) as AdminSection;
  const desk = useDesk();
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const current = menu.current?.querySelector<HTMLElement>("[aria-current]");
    if (current) menu.current!.scrollLeft = current.offsetLeft - 20;
    window.scrollTo(0, 0);
  }, [section, pedido, colecao, ferramenta]);
  if (!ORDER.includes(section) || secao === "hoje") return <Navigate to={PUBLIC_ROUTES.homeRankAdmin} replace />;

  const { label, intro, view } = SECTIONS[section];
  const counts: Partial<Record<AdminSection, number>> = {
    pedidos: desk.list.filter((order) => ["answer", "review", "ship"].includes(laneOf(order)) && LANES[laneOf(order)].yours).length,
    registros: desk.claims.length + desk.requests.length,
  };
  return (
    <RankChrome rank="S" title={section === "hoje" ? "Painel" : label} description="Administração da Tonart." signedIn inAccount>
      <div className="ac ad">
        <aside className="ac-side">
          <div className="ac-id">
            <b>T</b>
            <p>
              <strong>Painel Tonart</strong>
              Administração
            </p>
          </div>
          <nav ref={menu} aria-label="Painel">
            {ORDER.map((key) => {
              const Icon = SECTIONS[key].icon;
              return (
                <Link key={key} to={adminPath(key)} aria-current={key === section ? "page" : undefined}>
                  <Icon size={20} aria-hidden="true" />
                  {SECTIONS[key].label}
                  {counts[key] ? <span>{counts[key]}</span> : null}
                </Link>
              );
            })}
            <Link className="ad-leave" to={PUBLIC_ROUTES.homeRankAccount}>
              <UserRound size={20} aria-hidden="true" />
              Minha conta
            </Link>
          </nav>
          {desk.example && <p className="ac-demo">Dados de exemplo</p>}
        </aside>
        <div className="ac-main">
          {section !== "hoje" && !pedido && !colecao && !ferramenta && (
            <header className="ac-title">
              <h1>{label}</h1>
              <p>{intro}</p>
            </header>
          )}
          {pedido ? <OrderDesk key={pedido} id={pedido} desk={desk} /> : colecao ? <CollectionEditor key={colecao} id={colecao} /> : ferramenta ? <DeskTool id={ferramenta} /> : view(desk)}
        </div>
      </div>
    </RankChrome>
  );
}
