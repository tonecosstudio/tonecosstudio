import { beforeEach, describe, expect, it, vi } from "vitest";

const deskRpc = vi.hoisted(() => vi.fn());
const listProfiles = vi.hoisted(() => vi.fn());
const overview = vi.hoisted(() => vi.fn());
vi.mock("./desk-service", () => ({ deskRpc }));
vi.mock("./example-mode", () => ({ isDeskExample: () => false }));
vi.mock("@/services/admin/overview/tonart-admin-profiles-service", () => ({
  listTonartAdminProfiles: listProfiles,
}));
vi.mock("@/services/admin/overview/tonart-admin-workspace-service", () => ({
  getTonartAdminOverview: overview,
}));

import { loadCoinLedger, loadDeskCustomers } from "./customers-service";

const profile = (id: string) => ({
  id,
  email: `${id}@teste.local`,
  fullName: id,
  whatsapp: null,
  phone: "11",
  createdAt: "2026-01-01T00:00:00Z",
  isAdmin: false,
});

describe("leitura dos clientes", () => {
  beforeEach(() => vi.resetAllMocks());

  it("sem a atualização do banco, lista todos os cadastros página por página", async () => {
    deskRpc.mockRejectedValue(new Error("DESK_MIGRATION_MISSING"));
    listProfiles.mockImplementation(({ offset }: { offset: number }) =>
      Promise.resolve({ total: 130, rows: [profile(`c${offset}`)] }),
    );
    const { complete, customers } = await loadDeskCustomers();
    expect(complete).toBe(false);
    expect(customers.map((item) => item.id)).toEqual(["c0", "c100"]);
    expect(customers[0]).toMatchObject({ coins: null, piecePrices: null });
  });

  it("não esconde uma recusa do banco atrás da lista antiga", async () => {
    deskRpc.mockRejectedValue(new Error("ADMIN_REQUIRED"));
    await expect(loadDeskCustomers()).rejects.toThrow("ADMIN_REQUIRED");
    expect(listProfiles).not.toHaveBeenCalled();
  });

  it("pede o extrato em partes de 100", async () => {
    deskRpc.mockImplementation((_name: string, args: { p_offset: number }) =>
      Promise.resolve({ total: 180, rows: [{ id: `l${args.p_offset}` }] }),
    );
    const ledger = await loadCoinLedger("ana", 150);
    expect(
      deskRpc.mock.calls.map(([, args]) => [args.p_limit, args.p_offset]),
    ).toEqual([
      [100, 0],
      [50, 100],
    ]);
    expect(ledger).toMatchObject({ complete: true, total: 180 });
  });

  it("sem a leitura nova, separa os lançamentos do cliente e marca os estornados", async () => {
    deskRpc.mockRejectedValue(new Error("DESK_MIGRATION_MISSING"));
    overview.mockResolvedValue({
      recentCoinEntries: [
        { id: "1", userId: "ana", reversesEntryId: null },
        { id: "2", userId: "ana", reversesEntryId: "1" },
        { id: "3", userId: "bia", reversesEntryId: null },
      ],
    });
    const ledger = await loadCoinLedger("ana");
    expect(ledger.rows.map((row) => [row.id, row.reversed])).toEqual([
      ["1", true],
      ["2", false],
    ]);
  });
});
