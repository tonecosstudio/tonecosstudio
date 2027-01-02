/**
 * Quem vende: dados que a loja online precisa mostrar. O rodapé só os exibe
 * quando os três estão preenchidos.
 */
export const COMPANY = {
  legalName: "",
  cnpj: "",
  address: "",
} as const;

/** Linha do rodapé com os dados da empresa, ou nada enquanto faltarem. */
export function companyLine({
  legalName,
  cnpj,
  address,
}: Record<keyof typeof COMPANY, string> = COMPANY): string | null {
  return legalName && cnpj && address
    ? `${legalName}, CNPJ ${cnpj}. ${address}`
    : null;
}
