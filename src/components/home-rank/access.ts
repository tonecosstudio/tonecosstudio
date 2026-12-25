import { isTonartCustomerAccountsPubliclyVisible } from "@/config/tonart-launch-visibility";

/**
 * Lançamento das contas de clientes. Fechado, o login continua para a equipe,
 * mas não há cadastro nem área do cliente. No ambiente local fica aberto.
 */
export function rankAccountsOpen(): boolean {
  return isTonartCustomerAccountsPubliclyVisible() || import.meta.env.DEV;
}
