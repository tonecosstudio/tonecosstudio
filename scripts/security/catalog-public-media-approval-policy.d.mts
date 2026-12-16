export function isRestrictedCatalogMediaPath(path: unknown): boolean;
export const approvedPublicMediaPaths: Set<string>;
export function validatePublicRenderApprovals(data: unknown, restricted?: unknown): Set<string>;
export function deriveQuarantineBlockedCatalogModelIds(restricted?: unknown, approvedData?: unknown): Set<string>;
export const quarantineBlockedCatalogModelIds: Set<string>;
export function partitionCatalogModelsByQuarantine<T extends { id: string }>(models: readonly T[], blockedIds?: Set<string>): { publishable: T[]; blocked: T[] };
