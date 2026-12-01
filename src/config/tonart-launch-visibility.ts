/** Temporary public launch switches. Default to hidden; implementation and data remain intact. */
export function isTonartCoinsPubliclyVisible(): boolean {
  return import.meta.env.VITE_TONART_COINS_PUBLICLY_VISIBLE === "true";
}

export function isTonartPreorderEntryPubliclyVisible(): boolean {
  return import.meta.env.VITE_TONART_PREORDER_ENTRY_PUBLICLY_VISIBLE === "true";
}

/** Customer accounts and sign-up remain unavailable until a separate launch approval. */
export function isTonartCustomerAccountsPubliclyVisible(): boolean {
  return (
    import.meta.env.VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE === "true"
  );
}
