import { PUBLIC_ROUTES } from "@/config/routes";

export type AdminSection = "hoje" | "pedidos" | "catalogo" | "colecoes" | "clientes" | "coins" | "registros" | "calculadora" | "ferramentas" | "regras";

export const adminPath = (section: AdminSection) =>
  section === "hoje" ? PUBLIC_ROUTES.homeRankAdmin : `${PUBLIC_ROUTES.homeRankAdmin}/${section}`;
