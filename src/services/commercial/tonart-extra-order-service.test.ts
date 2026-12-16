import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cancelTonartExtraOrder } from "./tonart-extra-order-service";

// Correção do estágio 11 (arbitragem SITE-COVERAGE-ARBITRAGEM):
// submitTonartExtraOrder foi removida do serviço; os 4 testes de
// submit foram APOSENTADOS. OBSERVAÇÃO NOMEADA para a coordenação: a
// RPC submit_tonart_extra_order_for_current_user SEGUE no contrato
// do banco (tipos gerados em src/integrations/supabase/
// tonecos-mvp.types.ts) mas sem nenhum cliente — se o checkout extra
// deve existir é pergunta de produto, não motivo para ressuscitar a
// função a partir deste teste. O cancelamento segue vivo e provado.

const QUOTE = "11111111-1111-4111-8111-111111111111";
const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  auth: vi.fn(),
  assertCommercial: vi.fn(),
  localPreview: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: mocks.rpc },
}));
vi.mock("@/services/auth/current-user", () => ({
  requireAuthenticatedUserId: mocks.auth,
}));
vi.mock("@/config/tonecos-commercial-authority", () => ({
  assertTonecosCommercialEnabled: mocks.assertCommercial,
}));
vi.mock("@/services/customer/tonecos-account-service", () => ({
  isTonecosLocalPreviewEnabled: mocks.localPreview,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue("44444444-4444-4444-8444-444444444444");
  mocks.localPreview.mockReturnValue(false);
});
afterEach(() => vi.unstubAllEnvs());

describe("TONART extra checkout service", () => {
  it("submits cancellation through the existing quote authority", async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        quote_id: QUOTE,
        status: "archived",
        payment_status: "failed",
        coins_reversed: "25.25",
        balance: "40.75",
        idempotent: true,
      },
      error: null,
    });
    await expect(cancelTonartExtraOrder(QUOTE)).resolves.toEqual({
      quoteId: QUOTE,
      coinsReversed: 25.25,
      balance: 40.75,
      idempotent: true,
    });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(
      "cancel_tonart_extra_order_for_current_user",
      { p_quote_id: QUOTE },
    );
  });
});
