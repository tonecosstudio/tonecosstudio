/** Temporary public launch switches. Default to hidden; implementation and data remain intact. */
export function isTonartCoinsPubliclyVisible(): boolean {
  return import.meta.env.VITE_TONART_COINS_PUBLICLY_VISIBLE === "true";
}

export function isTonartPreorderEntryPubliclyVisible(): boolean {
  return import.meta.env.VITE_TONART_PREORDER_ENTRY_PUBLICLY_VISIBLE === "true";
}
