import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabase } from "@/integrations/supabase/client";
import { createSupportConversationRpc } from "./support-conversation-mutations-service";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: vi.fn(),
  },
}));

const conversationId = "11111111-1111-4111-8111-111111111111";
const userId = "33333333-3333-4333-8333-333333333333";
const assigneeId = "44444444-4444-4444-8444-444444444444";
const orderId = "55555555-5555-4555-8555-555555555555";

function conversationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: conversationId,
    user_id: userId,
    subject: "Preciso de ajuda",
    status: "new",
    priority: "normal",
    tags: ["pedido"],
    risk_flags: [],
    order_id: null,
    quote_id: null,
    subscription_id: null,
    payment_id: null,
    promised_date: null,
    assigned_to: null,
    ...overrides,
  };
}

describe("support-conversation-mutations-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("binds conversation creation to normalized requested fields", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({
      data: conversationRow({
        subject: "Preciso de ajuda",
        status: "new",
        priority: "normal",
        tags: ["pedido", "urgente"],
        order_id: orderId,
      }),
      error: null,
    } as never);

    await expect(
      createSupportConversationRpc({
        userId,
        subject: "  Preciso de ajuda  ",
        status: "new",
        priority: "normal",
        tags: ["pedido", "urgente"],
        orderId,
      }),
    ).resolves.toMatchObject({
      id: conversationId,
      user_id: userId,
      subject: "Preciso de ajuda",
      tags: ["pedido", "urgente"],
      order_id: orderId,
    });
  });

  it.each([
    null,
    {},
    conversationRow({ id: "invalid" }),
    conversationRow({ user_id: assigneeId }),
    conversationRow({ subject: "Outro assunto" }),
    conversationRow({ status: "closed" }),
    conversationRow({ priority: "high" }),
    conversationRow({ tags: ["duvida"] }),
  ])("rejects malformed or mismatched conversation creation data %#", async (value) => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: value, error: null } as never);

    await expect(
      createSupportConversationRpc({
        userId,
        subject: "Preciso de ajuda",
        tags: ["pedido"],
      }),
    ).rejects.toThrow();
  });

  it("accepts tag ordering differences while preserving the same normalized set", async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({
      data: conversationRow({ tags: ["urgente", "pedido"] }),
      error: null,
    } as never);

    await expect(
      createSupportConversationRpc({
        userId,
        subject: "Preciso de ajuda",
        tags: ["pedido", "urgente", "pedido"],
      }),
    ).resolves.toMatchObject({ id: conversationId });
  });
});
