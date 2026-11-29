export const TONART_LEGAL_DOCUMENT_VERSIONS = {
  terms: "2026-11-29",
  privacy: "2026-11-29",
} as const;

export type TonartLegalAcceptance = {
  termsAccepted: boolean;
  privacyAccepted: boolean;
};
