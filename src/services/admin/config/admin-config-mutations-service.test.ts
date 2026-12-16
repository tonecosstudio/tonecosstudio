import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assignCollectionToTierRpc,
  bulkAssignCollectionsToTierRpc,
  savePricingTierPlanRpc,
  saveSubscriptionPlanConfigurationRpc,
  unassignCollectionFromTierRpc,
  updateAdminPaymentSetting,
  updateAdminProductionSetting,
  upsertAdminSystemSettings,
} from "./admin-config-mutations-service";

const mocks = vi.hoisted(() => ({
  callAdminRpc: vi.fn(),
}));

vi.mock("@/services/admin/rpc/admin-rpc-gateway", () => ({
  callAdminRpc: mocks.callAdminRpc,
}));

const planId = "11111111-1111-4111-8111-111111111111";
const tierId = "22222222-2222-4222-8222-222222222222";
const collectionId = "44444444-4444-4444-8444-444444444444";
const collectionId2 = "55555555-5555-4555-8555-555555555555";
const otherId = "77777777-7777-4777-8777-777777777777";

describe("admin-config-mutations-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.callAdminRpc.mockResolvedValue(null);
  });

  it("envia configuracoes publicas permitidas e exige a contagem confirmada", async () => {
    mocks.callAdminRpc.mockResolvedValue({ updated: 2 });

    await expect(
      upsertAdminSystemSettings({
        company_name: "OrdaX",
        shipping_business_days: "5",
      }),
    ).resolves.toBeUndefined();

    expect(mocks.callAdminRpc).toHaveBeenCalledWith("admin_upsert_system_settings", {
      p_updates: {
        company_name: "OrdaX",
        shipping_business_days: "5",
      },
    });

    mocks.callAdminRpc.mockResolvedValue({ updated: 1 });
    await expect(
      upsertAdminSystemSettings({ company_name: "OrdaX", shipping_business_days: "5" }),
    ).rejects.toThrow("System settings update returned an unexpected updated");
  });

  it.each([
    "stripe_secret",
    "stripe_secret_key",
    "api_key",
    "provider_api_key_v2",
    "service_role_key",
    "access_token",
    "refresh_token",
    "client_secret",
    "database_password",
    "integration_credential",
  ])("bloqueia chave sensivel antes de chamar o RPC: %s", async (key) => {
    await expect(upsertAdminSystemSettings({ [key]: "sensitive-value" })).rejects.toThrow(
      "Configuracao sensivel nao pode ser salva em system_settings publico",
    );

    expect(mocks.callAdminRpc).not.toHaveBeenCalled();
  });

  it("rejeita update vazio de system settings antes de chamar o backend", async () => {
    await expect(upsertAdminSystemSettings({})).rejects.toThrow("Nenhuma configuracao fornecida");
    expect(mocks.callAdminRpc).not.toHaveBeenCalled();
  });

  it("aceita lote comercial valido (Coins, precos e faixas de entrada)", async () => {
    const updates = {
      coins_cashback_base_percent: "5",
      coins_cashback_collector_percent: "7",
      coins_cashback_legend_percent: "8",
      coins_usage_cap_percent: "40",
      coins_plan_bonus_per_piece: "10",
      default_price_full: "490",
      default_price_pix: "465.5",
      default_deposit_amount: "100",
      pix_discount_percentage: "5",
      deposit_tier_1_max_price: "500",
      deposit_tier_1_amount: "50",
      deposit_tier_2_max_price: "1500",
      deposit_tier_2_amount: "100",
      deposit_tier_3_amount: "200",
      monthly_production_limit: "30",
      sales_open_day: "1",
    };
    mocks.callAdminRpc.mockResolvedValue({ updated: Object.keys(updates).length });

    await expect(upsertAdminSystemSettings(updates)).resolves.toBeUndefined();
    expect(mocks.callAdminRpc).toHaveBeenCalledWith("admin_upsert_system_settings", {
      p_updates: updates,
    });
  });

  it("aceita chave comercial isolada sem exigir o conjunto inteiro", async () => {
    mocks.callAdminRpc.mockResolvedValue({ updated: 1 });

    await expect(
      upsertAdminSystemSettings({ coins_usage_cap_percent: "40" }),
    ).resolves.toBeUndefined();
  });

  it.each([
    [{ coins_usage_cap_percent: "101" }, "coins_usage_cap_percent"],
    [{ coins_cashback_base_percent: "-1" }, "coins_cashback_base_percent"],
    [{ coins_usage_cap_percent: "abc" }, "coins_usage_cap_percent"],
    [{ coins_usage_cap_percent: "" }, "coins_usage_cap_percent"],
    [{ coins_plan_bonus_per_piece: "2.5" }, "coins_plan_bonus_per_piece"],
    [{ pix_discount_percentage: "100.5" }, "pix_discount_percentage"],
    [{ default_price_full: "0" }, "default_price_full"],
    [{ default_price_pix: "0" }, "default_price_pix"],
    [{ monthly_production_limit: "0" }, "monthly_production_limit"],
    [{ monthly_production_limit: "1.5" }, "monthly_production_limit"],
    [{ sales_open_day: "32" }, "sales_open_day"],
    [{ sales_open_day: "0" }, "sales_open_day"],
  ])("rejeita valor fora da faixa/tipo da leitura: %o", async (updates, key) => {
    await expect(upsertAdminSystemSettings(updates)).rejects.toThrow(
      `Configuração comercial inválida: ${key}`,
    );
    expect(mocks.callAdminRpc).not.toHaveBeenCalled();
  });

  it.each([
    [
      { coins_cashback_base_percent: "7", coins_cashback_collector_percent: "5" },
      "coins_cashback_collector_percent",
    ],
    [
      { coins_cashback_collector_percent: "8", coins_cashback_legend_percent: "7" },
      "coins_cashback_legend_percent",
    ],
    [
      { default_price_full: "100", default_price_pix: "150" },
      "default_price_pix",
    ],
    [
      { default_price_full: "100", default_deposit_amount: "101" },
      "default_deposit_amount",
    ],
    [
      { deposit_tier_1_max_price: "500", deposit_tier_1_amount: "501" },
      "deposit_tier_1_amount",
    ],
    [
      { deposit_tier_1_max_price: "500", deposit_tier_2_max_price: "500" },
      "deposit_tier_2_max_price",
    ],
    [
      { deposit_tier_2_max_price: "1500", deposit_tier_3_amount: "1501" },
      "deposit_tier_3_amount",
    ],
  ])("rejeita inconsistencia entre chaves do mesmo lote: %o", async (updates, key) => {
    await expect(upsertAdminSystemSettings(updates)).rejects.toThrow(
      `Configuração comercial inválida: ${key}`,
    );
    expect(mocks.callAdminRpc).not.toHaveBeenCalled();
  });

  it("vincula settings de pagamento e producao a chave normalizada", async () => {
    mocks.callAdminRpc.mockResolvedValueOnce("pix_key_primary").mockResolvedValueOnce("monthly_capacity");

    await expect(
      updateAdminPaymentSetting({ key: " PIX_KEY_PRIMARY ", value: "123" }),
    ).resolves.toBeUndefined();
    await expect(
      updateAdminProductionSetting({ key: " MONTHLY_CAPACITY ", value: "100" }),
    ).resolves.toBeUndefined();
  });

  it("rejeita confirmacao de setting para outra chave", async () => {
    mocks.callAdminRpc.mockResolvedValue("pix_key_secondary");

    await expect(
      updateAdminPaymentSetting({ key: "pix_key_primary", value: "123" }),
    ).rejects.toThrow("Payment setting update returned an unexpected key");
  });

  it("vincula save de configuracao de plano de assinatura ao id persistido", async () => {
    mocks.callAdminRpc.mockResolvedValue(planId);
    await expect(
      saveSubscriptionPlanConfigurationRpc({ id: planId, data: { name: "Trimestral" } }),
    ).resolves.toBeUndefined();

    expect(mocks.callAdminRpc).toHaveBeenCalledWith(
      "admin_save_subscription_plan_configuration",
      { p_plan_id: planId, p_data: { name: "Trimestral" } },
    );

    mocks.callAdminRpc.mockResolvedValue(otherId);
    await expect(
      saveSubscriptionPlanConfigurationRpc({ id: planId, data: { name: "Trimestral" } }),
    ).rejects.toThrow(
      "Subscription plan configuration save returned an unexpected resource id",
    );
  });

  it("vincula save de pricing tier ao id persistido", async () => {
    mocks.callAdminRpc.mockResolvedValue(tierId);
    await expect(savePricingTierPlanRpc({ id: tierId, data: { name: "Premium" } })).resolves.toBeUndefined();

    mocks.callAdminRpc.mockResolvedValue(otherId);
    await expect(savePricingTierPlanRpc({ id: tierId, data: { name: "Premium" } })).rejects.toThrow(
      "Pricing tier plan save returned an unexpected resource id",
    );
  });

  it("vincula atribuicao individual ao collection id solicitado", async () => {
    mocks.callAdminRpc.mockResolvedValue(collectionId);
    await expect(assignCollectionToTierRpc({ collectionId, tierId })).resolves.toBeUndefined();

    mocks.callAdminRpc.mockResolvedValue(otherId);
    await expect(assignCollectionToTierRpc({ collectionId, tierId })).rejects.toThrow(
      "Collection tier assignment returned an unexpected resource id",
    );
  });

  it("exige ids exatos e zero falhas na atribuicao em massa", async () => {
    mocks.callAdminRpc.mockResolvedValue({
      ok: true,
      success: [collectionId, collectionId2],
      failed: [],
    });

    await expect(
      bulkAssignCollectionsToTierRpc<{ ok: boolean; success: string[]; failed: unknown[] }>({
        tierId,
        collectionIds: [collectionId, collectionId2],
      }),
    ).resolves.toMatchObject({ ok: true, success: [collectionId, collectionId2], failed: [] });

    mocks.callAdminRpc.mockResolvedValue({
      ok: true,
      success: [collectionId2, collectionId],
      failed: [],
    });
    await expect(
      bulkAssignCollectionsToTierRpc({ tierId, collectionIds: [collectionId, collectionId2] }),
    ).rejects.toThrow("Bulk collection tier assignment returned an unexpected resource id");
  });

  it("vincula remocao de atribuicao ao collection id solicitado", async () => {
    mocks.callAdminRpc.mockResolvedValue(collectionId);
    await expect(unassignCollectionFromTierRpc(collectionId)).resolves.toBeUndefined();

    mocks.callAdminRpc.mockResolvedValue(otherId);
    await expect(unassignCollectionFromTierRpc(collectionId)).rejects.toThrow(
      "Collection tier removal returned an unexpected resource id",
    );
  });
});

// APOSENTADOS na correção do estágio 11 (arbitragem
// SITE-COVERAGE-ARBITRAGEM): os testes das nove mutações apagadas na Onda
// B4 (95d08cc), sem chamador de produção e sem equivalente 1:1 na
// superfície viva deste serviço:
// - updateSubscriptionPlanCollectionLimitRpc: o limite de coleções do
//   plano virou campo do save genérico de configuração do plano —
//   saveSubscriptionPlanConfigurationRpc, com a confirmação de id provada
//   no teste acima.
// - updateStandalonePricingRpc e updatePricingContextMultipliersRpc:
//   não há mutação client-side viva de pricing avulso/contextual.
// - deletePricingTierRpc: não há mutação viva de exclusão de tier.
// - assignCollectionsToTierRpc (substituir-todas): substituída por
//   assignCollectionToTierRpc + bulkAssignCollectionsToTierRpc,
//   ambas provadas acima.
// - updatePurchaseModeRpc: purchase_modes é da geração comercial
//   aposentada (arbitragem do estágio 10).
// - saveCollectionTypeRpc, updateCharacterPriceMultiplierRpc e
//   bulkUpdateCharacterPriceMultipliersRpc: sem mutação client-side viva.
