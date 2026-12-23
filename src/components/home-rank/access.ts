import { PUBLIC_ROUTES } from "@/config/routes";
import { isTonartCustomerAccountsPubliclyVisible } from "@/config/tonart-launch-visibility";

/**
 * As páginas de conta só existem na entrada comercial e seguem o portão de
 * lançamento do site. No ambiente local ficam abertas para revisão.
 */
export function rankAccountsOpen(): boolean {
  return (
    import.meta.env.VITE_TONECOS_COMMERCIAL_MVP === "true" &&
    (isTonartCustomerAccountsPubliclyVisible() || import.meta.env.DEV)
  );
}

/** O pedido de orçamento só existe na entrada comercial do site. */
export function rankQuotePath(): string {
  return import.meta.env.VITE_TONECOS_COMMERCIAL_MVP === "true"
    ? PUBLIC_ROUTES.homeRankQuote
    : PUBLIC_ROUTES.homeRankContact;
}
