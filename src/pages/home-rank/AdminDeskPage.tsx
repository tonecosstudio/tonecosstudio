import type { ReactNode } from "react";
import { Navigate, useParams } from "react-router-dom";
import { AdminShell } from "@/components/home-rank/admin/AdminShell";
import { CalculatorDesk } from "@/components/home-rank/admin/CalculatorDesk";
import { CatalogDesk } from "@/components/home-rank/admin/CatalogDesk";
import { CoinsDesk } from "@/components/home-rank/admin/CoinsDesk";
import { CollectionEditor } from "@/components/home-rank/admin/CollectionEditor";
import { CollectionsDesk } from "@/components/home-rank/admin/CollectionsDesk";
import { CustomerDesk } from "@/components/home-rank/admin/CustomerDesk";
import { CustomersDesk } from "@/components/home-rank/admin/CustomersDesk";
import { OrderDesk } from "@/components/home-rank/admin/OrderDesk";
import { OrdersBoard } from "@/components/home-rank/admin/OrdersBoard";
import { PastSalesDesk } from "@/components/home-rank/admin/PastSalesDesk";
import { RecordsDesk } from "@/components/home-rank/admin/RecordsDesk";
import { RulesDesk } from "@/components/home-rank/admin/RulesDesk";
import {
  SECTIONS,
  type AdminSection,
} from "@/components/home-rank/admin/sections";
import { DeskTool, ToolsDesk } from "@/components/home-rank/admin/ToolsDesk";
import { TodayPanel } from "@/components/home-rank/admin/TodayPanel";
import { PUBLIC_ROUTES } from "@/config/routes";
import { useDesk, type Desk } from "@/hooks/useDesk";
import { useDeskCustomers, type DeskCustomers } from "@/hooks/useDeskCustomers";
import { LANES, laneOf } from "@/services/admin/desk/order-lanes";
import "@/components/home-rank/account/account.css";
import "@/components/home-rank/admin/admin.css";

const VIEWS: Record<
  AdminSection,
  (desk: Desk, customers: DeskCustomers) => ReactNode
> = {
  hoje: (desk, customers) => <TodayPanel desk={desk} customers={customers} />,
  pedidos: (desk) => <OrdersBoard desk={desk} />,
  clientes: (_desk, customers) => <CustomersDesk customers={customers} />,
  registros: (desk, customers) => (
    <RecordsDesk desk={desk} customers={customers} />
  ),
  antigas: () => <PastSalesDesk />,
  catalogo: () => <CatalogDesk />,
  colecoes: () => <CollectionsDesk />,
  coins: (desk, customers) => <CoinsDesk desk={desk} customers={customers} />,
  calculadora: () => <CalculatorDesk />,
  regras: () => <RulesDesk />,
  ferramentas: () => <ToolsDesk />,
};
type Params = {
  secao?: string;
  pedido?: string;
  cliente?: string;
  colecao?: string;
  ferramenta?: string;
};

/** Painel do admin. A rota já passa pelo portão; o banco confere de novo em cada ação. */
export default function AdminDeskPage() {
  const { secao, pedido, cliente, colecao, ferramenta } = useParams<Params>();
  const desk = useDesk();
  const customers = useDeskCustomers(desk);
  const section = pedido
    ? "pedidos"
    : cliente
      ? "clientes"
      : colecao
        ? "colecoes"
        : ferramenta
          ? "ferramentas"
          : (secao ?? "hoje");
  if (!(section in SECTIONS) || secao === "hoje")
    return <Navigate to={PUBLIC_ROUTES.homeRankAdmin} replace />;

  const key = section as AdminSection;
  const { label, intro } = SECTIONS[key];
  const inside = pedido ? (
    <OrderDesk key={pedido} id={pedido} desk={desk} customers={customers} />
  ) : cliente ? (
    <CustomerDesk
      key={cliente}
      id={cliente}
      desk={desk}
      customers={customers}
    />
  ) : colecao ? (
    <CollectionEditor key={colecao} id={colecao} />
  ) : ferramenta ? (
    <DeskTool id={ferramenta} />
  ) : null;
  return (
    <AdminShell
      section={key}
      title={key === "hoje" ? "Painel" : label}
      desk={desk}
      customers={customers}
      counts={{
        pedidos: desk.list.filter(
          (order) =>
            ["answer", "review", "ship"].includes(laneOf(order)) &&
            LANES[laneOf(order)].yours,
        ).length,
        registros: desk.claims.length + desk.requests.length,
      }}
    >
      {inside ?? (
        <>
          {key !== "hoje" && (
            <header className="ac-title">
              <h1>{label}</h1>
              <p>{intro}</p>
            </header>
          )}
          {VIEWS[key](desk, customers)}
        </>
      )}
    </AdminShell>
  );
}
