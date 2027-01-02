/**
 * Opções públicas da loja, em um lugar só: `vite.config.ts` usa no ambiente
 * local, `scripts/cloudflare/build-pages.mjs` na montagem e o Worker ao ler o
 * catálogo. Tudo aqui já vai para o navegador de quem abre o site. Segredo não
 * entra neste arquivo.
 */

/** Projeto da loja, com a chave publicável (feita para o navegador). */
export const STORE_SUPABASE = {
  VITE_SUPABASE_URL: "https://rgsgxrkesreefxttwzlx.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_8cNFJn7CDgGwMClmUVjblg_nkUfwqu5",
};

/** Loja completa, em vez da biblioteca de consulta. */
export const STORE_MODE = {
  VITE_TONECOS_COMMERCIAL_MVP: "true",
  VITE_PUBLIC_CATALOG_MVP: "false",
  VITE_PREVIEW_READ_ONLY: "false",
  VITE_CATALOG_QUOTES_ENABLED: "true",
  VITE_CATALOG_SOURCE: "supabase",
};

export const STORE_CONTACT = {
  VITE_WEBSITE_URL: "https://tonartstudio.com.br",
  VITE_COMPANY_NAME: "TONART Studio",
  VITE_CONTACT_EMAIL: "tonecosstudio@gmail.com",
  VITE_SUPPORT_EMAIL: "tonecosstudio@gmail.com",
  VITE_PRIVACY_EMAIL: "tonecosstudio@gmail.com",
};

/** Conta do cliente e reserva com entrada, abertas para todos. */
export const STORE_OPEN = {
  VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE: "true",
  VITE_TONART_PREORDER_ENTRY_PUBLICLY_VISIBLE: "true",
};

/**
 * Enquanto o pagamento não estiver pronto, o site fica fora do Google.
 * No lançamento, trocar para `true` e publicar.
 */
export const STORE_LAUNCHED = false;

/** Depois do lançamento, a versão de `main` libera o Google e o mapa do site. */
export const STORE_RELEASE = {
  TONECOS_PUBLIC_INDEXING_RELEASE: "true",
  TONECOS_PUBLIC_ORIGIN: STORE_CONTACT.VITE_WEBSITE_URL,
};
