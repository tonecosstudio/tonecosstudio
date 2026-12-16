import { beforeEach, describe, expect, it, vi } from "vitest";
import { isAdmin, requireAdmin } from "./group-permissions-service";

// Correção do estágio 11 (arbitragem SITE-COVERAGE-ARBITRAGEM): a Onda
// B4 (95d08cc) apagou do serviço a família de permissões por membership
// — isGroupMember, canManageGroup, canSendGroupMessage, canDeleteGroup,
// canViewGroupMessages, requireGroupMember, requireGroupManagement.
// Os 18 testes dessa família foram APOSENTADOS: as funções não têm
// nenhum chamador de produção nem equivalente vivo no cliente; o
// serviço vivo mantém só o portão administrativo (isAdmin /
// requireAdmin, sobre a autoridade canônica currentUserHasAdminAccess).
// A imposição de membership, onde existe, é do banco/RLS.

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  getCurrentUserId: vi.fn(),
  assertCurrentUserId: vi.fn(),
  currentUserHasAdminAccess: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from },
}));
vi.mock("@/services/auth/current-user", () => ({
  getCurrentUserId: mocks.getCurrentUserId,
  assertCurrentUserId: mocks.assertCurrentUserId,
  currentUserHasAdminAccess: mocks.currentUserHasAdminAccess,
}));
vi.mock("@/lib/logger", () => ({ log: { error: mocks.error } }));

describe("group permissions — deny-by-default access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getCurrentUserId.mockResolvedValue("user-1");
    mocks.assertCurrentUserId.mockResolvedValue("user-1");
    mocks.currentUserHasAdminAccess.mockResolvedValue(true);
  });

  it("denies admin access without an authenticated user", async () => {
    mocks.getCurrentUserId.mockResolvedValueOnce(null);
    await expect(isAdmin()).resolves.toBe(false);
    expect(mocks.currentUserHasAdminAccess).not.toHaveBeenCalled();
  });

  it("uses the canonical admin authority for authenticated users", async () => {
    await expect(isAdmin()).resolves.toBe(true);
    expect(mocks.currentUserHasAdminAccess).toHaveBeenCalledOnce();
  });

  it("fails closed when the admin authority reports a denial", async () => {
    mocks.currentUserHasAdminAccess.mockResolvedValueOnce(false);
    await expect(isAdmin()).resolves.toBe(false);
  });

  it("fails closed when permission lookups throw", async () => {
    mocks.currentUserHasAdminAccess.mockRejectedValueOnce(new Error("offline"));
    await expect(isAdmin()).resolves.toBe(false);
    expect(mocks.error).toHaveBeenCalledOnce();
  });

  it("throws an authorization error when administrative access is mandatory", async () => {
    mocks.currentUserHasAdminAccess.mockResolvedValueOnce(false);
    await expect(requireAdmin()).rejects.toThrow(
      "Acesso negado: apenas administradores",
    );
  });
});
