import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), assertUser: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from },
}));
vi.mock("@/services/auth/current-user", () => ({
  assertCurrentUserId: mocks.assertUser,
}));

import {
  AKATSUKI_COLLECTION_SLUG,
  listMyCollectionProgress,
} from "./collection-progress-service";

const USER = "11111111-1111-4111-8111-111111111111";
const COLLECTION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CHAR_A = "a0000000-0000-4000-8000-000000000001";
const CHAR_B = "b0000000-0000-4000-8000-000000000002";
const CHAR_C = "c0000000-0000-4000-8000-000000000003";
const CHAR_OTHER = "d0000000-0000-4000-8000-000000000004";
const SUBSCRIPTION = "22222222-2222-4222-8222-222222222222";

function makeBuilder(terminal: string, resolved: unknown) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "limit", "maybeSingle"]) {
    builder[method] =
      method === terminal
        ? vi.fn().mockResolvedValue(resolved)
        : vi.fn().mockReturnValue(builder);
  }
  return builder;
}

function mockTables(overrides: Record<string, unknown> = {}) {
  const tables: Record<string, unknown> = {
    collections: makeBuilder("maybeSingle", {
      data: { id: COLLECTION, name: "Akatsuki", slug: "akatsuki" },
      error: null,
    }),
    collection_characters: makeBuilder("limit", {
      data: [{ id: CHAR_A }, { id: CHAR_B }, { id: CHAR_C }],
      error: null,
    }),
    subscriptions: makeBuilder("limit", {
      data: [{ id: SUBSCRIPTION }],
      error: null,
    }),
    subscription_deliveries: makeBuilder("limit", {
      data: [
        { collection_character_id: CHAR_A },
        { collection_character_id: CHAR_B },
        // Mesma peça entregue duas vezes: conta uma só.
        { collection_character_id: CHAR_A },
        // Entrega antiga sem personagem ligado: não entra na conta.
        { collection_character_id: null },
      ],
      error: null,
    }),
    standalone_purchases: makeBuilder("limit", {
      data: [
        // Peça já contada pelo plano: sem duplicar.
        { collection_character_id: CHAR_B },
        { collection_character_id: CHAR_C },
        // Personagem fora desta coleção: ignorado.
        { collection_character_id: CHAR_OTHER },
      ],
      error: null,
    }),
  };
  for (const [table, resolved] of Object.entries(overrides)) {
    const terminal = table === "collections" ? "maybeSingle" : "limit";
    tables[table] = makeBuilder(terminal, resolved);
  }
  mocks.from.mockImplementation((table: string) => tables[table]);
  return tables;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertUser.mockResolvedValue(undefined);
  mockTables();
});

describe("listMyCollectionProgress", () => {
  it("sums distinct delivered characters from plan and standalone", async () => {
    const progress = await listMyCollectionProgress(
      USER,
      AKATSUKI_COLLECTION_SLUG,
    );
    expect(progress).toEqual({
      collectionId: COLLECTION,
      collectionSlug: "akatsuki",
      collectionName: "Akatsuki",
      total: 3,
      owned: 3,
      ownedCharacterIds: [CHAR_A, CHAR_B, CHAR_C],
    });
    expect(mocks.assertUser).toHaveBeenCalledExactlyOnceWith(USER);
  });

  it("returns zero owned when the collection exists but nothing was delivered", async () => {
    mockTables({
      subscription_deliveries: { data: [], error: null },
      standalone_purchases: { data: [], error: null },
    });
    const progress = await listMyCollectionProgress(
      USER,
      AKATSUKI_COLLECTION_SLUG,
    );
    expect(progress).toEqual({
      collectionId: COLLECTION,
      collectionSlug: "akatsuki",
      collectionName: "Akatsuki",
      total: 3,
      owned: 0,
      ownedCharacterIds: [],
    });
  });

  it("returns null when the collection is not configured in the admin", async () => {
    mockTables({ collections: { data: null, error: null } });
    await expect(
      listMyCollectionProgress(USER, AKATSUKI_COLLECTION_SLUG),
    ).resolves.toBeNull();
  });

  it("returns null when the collection has no characters", async () => {
    mockTables({ collection_characters: { data: [], error: null } });
    await expect(
      listMyCollectionProgress(USER, AKATSUKI_COLLECTION_SLUG),
    ).resolves.toBeNull();
  });

  it("throws on an invalid slug", async () => {
    await expect(listMyCollectionProgress(USER, "Akatsuki!")).rejects.toThrow(
      "tonart_collection_progress_input_invalid",
    );
    expect(mocks.assertUser).not.toHaveBeenCalled();
  });

  it("throws when the user id is not the session user", async () => {
    mocks.assertUser.mockRejectedValue(
      new Error("Acesso negado ao usuario informado"),
    );
    await expect(
      listMyCollectionProgress(USER, AKATSUKI_COLLECTION_SLUG),
    ).rejects.toThrow("Acesso negado ao usuario informado");
  });

  it("throws when a read fails instead of inventing a count", async () => {
    mockTables({
      standalone_purchases: { data: null, error: new Error("offline") },
    });
    await expect(
      listMyCollectionProgress(USER, AKATSUKI_COLLECTION_SLUG),
    ).rejects.toThrow("offline");
  });
});
