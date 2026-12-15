import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCustomerOrderProgress } from "./order-progress-service";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const QUEUE_ID = "99999999-9999-4999-8999-999999999999";
const ORDER_ID = "a0000000-0000-4000-8000-000000000001";

type FakeResult = { data: unknown; error: Error | null };

const db = vi.hoisted(() => ({
  queueMain: { data: null, error: null } as FakeResult,
  queueCarrier: { data: null, error: null } as FakeResult,
  stages: { data: [], error: null } as FakeResult,
  choice: { data: null, error: null } as FakeResult,
}));

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  requireAuthenticatedUserId: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from },
}));

vi.mock("@/services/auth/current-user", () => ({
  requireAuthenticatedUserId: mocks.requireAuthenticatedUserId,
}));

function queueRow(overrides: Record<string, unknown> = {}) {
  return {
    id: QUEUE_ID,
    order_id: ORDER_ID,
    order_type: "standalone_purchase",
    user_id: USER_ID,
    current_stage: "painting",
    production_status: "in_production",
    choice_status: "pending",
    choice_deadline: null,
    character_id: null,
    character_name: null,
    estimated_completion_date: null,
    production_started_at: null,
    production_completed_at: null,
    collection_id: null,
    collection_name: null,
    tracking_code: "AA123456789BR",
    ...overrides,
  };
}

function createQueueQuery() {
  let selectArg = "";
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  };
  query.select.mockImplementation((columns: string) => {
    selectArg = columns;
    return query;
  });
  query.eq.mockReturnValue(query);
  query.maybeSingle.mockImplementation(() =>
    Promise.resolve(
      selectArg.trim() === "tracking_carrier"
        ? db.queueCarrier
        : db.queueMain,
    ),
  );
  return query;
}

function createStagesQuery() {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.order.mockImplementation(() => Promise.resolve(db.stages));
  return query;
}

function createChoiceQuery() {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.maybeSingle.mockImplementation(() => Promise.resolve(db.choice));
  return query;
}

function createEmptyQuery() {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.maybeSingle.mockImplementation(() =>
    Promise.resolve({ data: null, error: null }),
  );
  return query;
}

describe("fetchCustomerOrderProgress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAuthenticatedUserId.mockResolvedValue(USER_ID);
    db.queueMain = { data: queueRow(), error: null };
    db.queueCarrier = {
      data: { tracking_carrier: "Correios" },
      error: null,
    };
    db.stages = { data: [], error: null };
    db.choice = { data: null, error: null };
    mocks.from.mockImplementation((table: string) => {
      if (table === "production_queue") return createQueueQuery();
      if (table === "production_stages") return createStagesQuery();
      if (table === "character_choices") return createChoiceQuery();
      return createEmptyQuery();
    });
  });

  it("reads stage, tracking code and carrier from decoupled reads", async () => {
    db.stages = {
      data: [
        { stage_name: "printing", completed_at: "2026-11-01T10:00:00.000Z" },
      ],
      error: null,
    };
    const progress = await fetchCustomerOrderProgress(
      ORDER_ID,
      "standalone_purchase",
    );
    expect(progress.currentStage).toBe("painting");
    expect(progress.trackingCode).toBe("AA123456789BR");
    expect(progress.trackingCarrier).toBe("Correios");
    // A transportadora vem de uma segunda leitura da fila, não do
    // select principal: a fila é consultada duas vezes.
    expect(
      mocks.from.mock.calls.filter(([table]) => table === "production_queue"),
    ).toHaveLength(2);
    const printing = progress.stages.find(
      (stage) => stage.name === "printing",
    );
    expect(printing?.status).toBe("completed");
    expect(printing?.completedAt).toBe("2026-11-01T10:00:00.000Z");
    const painting = progress.stages.find(
      (stage) => stage.name === "painting",
    );
    expect(painting?.status).toBe("current");
  });

  it("keeps stage and tracking code when the carrier read fails (L9)", async () => {
    db.queueCarrier = { data: null, error: new Error("column missing") };
    const progress = await fetchCustomerOrderProgress(
      ORDER_ID,
      "standalone_purchase",
    );
    expect(progress.currentStage).toBe("painting");
    expect(progress.trackingCode).toBe("AA123456789BR");
    expect(progress.trackingCarrier).toBeNull();
  });

  it("builds the stages from the current stage when the stages read fails (L9)", async () => {
    db.stages = { data: null, error: new Error("stages offline") };
    const progress = await fetchCustomerOrderProgress(
      ORDER_ID,
      "standalone_purchase",
    );
    expect(progress.currentStage).toBe("painting");
    expect(progress.stages).toHaveLength(12);
    expect(
      progress.stages.every((stage) => stage.completedAt === null),
    ).toBe(true);
    const painting = progress.stages.find(
      (stage) => stage.name === "painting",
    );
    expect(painting?.status).toBe("current");
    expect(progress.trackingCarrier).toBe("Correios");
  });

  it("still throws when the queue row itself cannot be read (L9)", async () => {
    db.queueMain = { data: null, error: new Error("queue offline") };
    await expect(
      fetchCustomerOrderProgress(ORDER_ID, "standalone_purchase"),
    ).rejects.toThrow("queue offline");
  });
});
