import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCoinsBalance } from "./coins-balance-service";

const USER_ID = "11111111-1111-4111-8111-111111111111";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  requireAuthenticatedUserId: vi.fn(),
  assertCurrentUserId: vi.fn(),
  getTonecosCurrentUser: vi.fn(),
  getMyTonecosCoinBalance: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from },
}));

vi.mock("@/services/auth/current-user", () => ({
  requireAuthenticatedUserId: mocks.requireAuthenticatedUserId,
  assertCurrentUserId: mocks.assertCurrentUserId,
}));

vi.mock("@/services/customer/tonecos-account-service", () => ({
  getTonecosCurrentUser: mocks.getTonecosCurrentUser,
}));

vi.mock("./tonecos-coins-service", () => ({
  getMyTonecosCoinBalance: mocks.getMyTonecosCoinBalance,
}));

describe("coins balance service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAuthenticatedUserId.mockResolvedValue(USER_ID);
    mocks.assertCurrentUserId.mockResolvedValue(undefined);
    mocks.getTonecosCurrentUser.mockResolvedValue({ id: USER_ID });
    mocks.getMyTonecosCoinBalance.mockResolvedValue({
      balance: 250,
      totalEarned: 400,
      totalSpent: 150,
      entryCount: 2,
      updatedAt: "2026-09-17T12:00:00.000Z",
    });
  });

  it("reads the authenticated user's persisted balance from the canonical ledger adapter", async () => {
    await expect(fetchCoinsBalance()).resolves.toEqual({
      user_id: USER_ID,
      balance: 250,
      total_earned: 400,
      total_spent: 150,
      last_updated: "2026-09-17T12:00:00.000Z",
      updated_at: "2026-09-17T12:00:00.000Z",
    });
    expect(mocks.getTonecosCurrentUser).toHaveBeenCalledExactlyOnceWith();
    expect(mocks.getMyTonecosCoinBalance).toHaveBeenCalledExactlyOnceWith();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("validates an explicitly supplied user id before reading the canonical ledger", async () => {
    await fetchCoinsBalance(USER_ID);
    expect(mocks.assertCurrentUserId).toHaveBeenCalledExactlyOnceWith(USER_ID);
    expect(mocks.requireAuthenticatedUserId).not.toHaveBeenCalled();
    expect(mocks.getMyTonecosCoinBalance).toHaveBeenCalledOnce();
  });

  it("returns zero only when the authoritative ledger reports zero", async () => {
    mocks.getMyTonecosCoinBalance.mockResolvedValue({
      balance: 0,
      totalEarned: 0,
      totalSpent: 0,
      entryCount: 0,
      updatedAt: null,
    });
    await expect(fetchCoinsBalance()).resolves.toEqual({
      user_id: USER_ID,
      balance: 0,
      total_earned: 0,
      total_spent: 0,
      last_updated: null,
      updated_at: null,
    });
  });

  it("propagates authoritative ledger read failures without fabricating a zero balance", async () => {
    mocks.getMyTonecosCoinBalance.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(fetchCoinsBalance()).rejects.toThrow("database unavailable");
  });

  it("rejects guests before requesting a balance from the ledger", async () => {
    mocks.getTonecosCurrentUser.mockResolvedValueOnce(null);
    await expect(fetchCoinsBalance()).rejects.toThrow("tonecos_login_required");
    expect(mocks.getMyTonecosCoinBalance).not.toHaveBeenCalled();
  });
});
