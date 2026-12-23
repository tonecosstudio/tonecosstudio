import { PUBLIC_ROUTES } from "@/config/routes";

export type AccountSection =
  | "inicio"
  | "pedidos"
  | "estante"
  | "colecoes"
  | "avisos"
  | "coins"
  | "rank"
  | "dados";

export const accountPath = (section: AccountSection) =>
  section === "inicio"
    ? PUBLIC_ROUTES.homeRankAccount
    : `${PUBLIC_ROUTES.homeRankAccount}/${section}`;
