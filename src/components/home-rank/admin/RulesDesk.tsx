import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCoinsRules } from "@/hooks/useCoinsRules";
import { useCollectorSettings } from "@/hooks/useCollector";
import { usePricingSettings } from "@/hooks/usePricingSettings";
import { COINS_FIELDS, DEPOSIT_FIELDS, RANK_FIELDS, ruleProblem, type RuleField, type RuleGroup } from "@/services/admin/desk/site-rules";
import { clearCoinsRulesCache } from "@/services/coins/coins-rules-service";
import { COINS_ON_ORDERS_KEY, loadCoinsOnOrders } from "@/services/collector/coins-on-order";
import { isDeskExample } from "@/services/admin/desk/example-mode";
import { getLocalFallbackSettings } from "@/services/commercial/tonart-commercial-fallback";
import { collectorErrorText, saveSiteSettings } from "@/services/collector/collector-service";
import { DEFAULT_COLLECTOR_SETTINGS, toSettingValues } from "@/services/collector/collector-settings-service";
import { clearPricingCache } from "@/services/pricing/pricing-settings-service";
import { Block } from "../account/parts";
import { Fail } from "./parts";

const SWITCHES = [
  ["collection_payment_monthly_enabled", "Aceitar coleção paga por mês"],
  ["collection_payment_full_enabled", "Aceitar coleção paga de uma vez"],
] as const;

function RuleForm({ group, fields, initial }: { group: RuleGroup; fields: RuleField[]; initial: Record<string, string> }) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: string, value: string) => {
    setSaved(false);
    setValues((current) => ({ ...current, [key]: value }));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = ruleProblem(group, values);
    setError(problem ?? "");
    if (problem || busy) return;
    setBusy(true);
    try {
      await saveSiteSettings(values);
      clearCoinsRulesCache();
      clearPricingCache();
      await Promise.all(["collector-settings", "coins-rules", "pricing-settings"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      setSaved(true);
    } catch (reason) {
      setError(collectorErrorText(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="hr-panel" onSubmit={submit}>
      <div className="ad-rules" data-group={group}>
        {fields.map((field) => (
          <label key={field.key}>
            {field.label}
            <span>
              <input required type="number" min="0" step={field.whole ? 1 : "any"} value={values[field.key] ?? ""} onChange={(event) => set(field.key, event.target.value)} />
              {field.unit}
            </span>
          </label>
        ))}
      </div>
      {group === "rank" &&
        SWITCHES.map(([key, label]) => (
          <label key={key} className="hr-check">
            <input type="checkbox" checked={values[key] === "true"} onChange={(event) => set(key, String(event.target.checked))} />
            {label}
          </label>
        ))}
      <Fail text={error} />
      {saved && (
        <p className="hr-ok" role="status">
          Regras salvas. O site já usa os novos valores.
        </p>
      )}
      <button type="submit" className="hr-button ad-start" disabled={busy}>
        {busy ? "Salvando…" : "Salvar"}
      </button>
    </form>
  );
}

/** Só aparece quando o banco já tem a chave, ou seja, com a atualização aplicada. */
function CoinsSwitch() {
  const queryClient = useQueryClient();
  const example = isDeskExample();
  const { data } = useQuery({ queryKey: ["coins-on-orders"], queryFn: () => (example ? true : loadCoinsOnOrders()) });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (data === undefined || data === null) return null;
  return (
    <div className="hr-panel">
      <label className="hr-check">
        <input
          type="checkbox"
          checked={data}
          disabled={busy}
          onChange={async (event) => {
            const next = event.target.checked;
            setBusy(true);
            setError("");
            try {
              if (!example) await saveSiteSettings({ [COINS_ON_ORDERS_KEY]: String(next) });
              queryClient.setQueryData(["coins-on-orders"], next);
            } catch (reason) {
              setError(collectorErrorText(reason));
            } finally {
              setBusy(false);
            }
          }}
        />
        Clientes podem usar Coins no restante dos pedidos
      </label>
      <p className="hr-note">Antes de ligar, atualize os Termos: hoje eles dizem que orçamentos não aceitam Coins.</p>
      <Fail text={error} />
    </div>
  );
}

/** Coins, entrada, rank e coleções: tudo que muda valor no site. */
export function RulesDesk() {
  const collector = useCollectorSettings();
  const coins = useCoinsRules();
  const pricing = usePricingSettings();
  // Leitura que falha não vira formulário vazio: parte dos valores padrão do projeto.
  const standard = getLocalFallbackSettings();
  const fallback = (fields: RuleField[]) => Object.fromEntries(fields.map(({ key }) => [key, String(standard.get(key) ?? "")]));
  const rules = coins.data?.rules;
  const tiers = pricing.data?.depositTiers;
  const skeleton = <div className="ac-skeleton" role="status" aria-label="Carregando regras" />;
  return (
    <>
      <Block title="Entrada para reservar">
        {pricing.isPending ? (
          skeleton
        ) : (
          <RuleForm
            group="deposit"
            fields={DEPOSIT_FIELDS}
            initial={
              tiers
                ? {
                    deposit_tier_1_max_price: String(tiers.tier1MaxPrice),
                    deposit_tier_1_amount: String(tiers.tier1Amount),
                    deposit_tier_2_max_price: String(tiers.tier2MaxPrice),
                    deposit_tier_2_amount: String(tiers.tier2Amount),
                    deposit_tier_3_amount: String(tiers.tier3Amount),
                  }
                : fallback(DEPOSIT_FIELDS)
            }
          />
        )}
      </Block>
      <Block title="Coins">
        {coins.isPending ? (
          skeleton
        ) : (
          <RuleForm
            group="coins"
            fields={COINS_FIELDS}
            initial={
              rules
                ? {
                    coins_cashback_base_percent: String(rules.cashbackBasePercent),
                    coins_cashback_collector_percent: String(rules.cashbackCollectorPercent),
                    coins_cashback_legend_percent: String(rules.cashbackLegendPercent),
                    coins_usage_cap_percent: String(rules.usageCapPercent),
                    coins_plan_bonus_per_piece: String(rules.planBonusPerPiece),
                  }
                : fallback(COINS_FIELDS)
            }
          />
        )}
      </Block>
      <CoinsSwitch />
      <Block title="Ranks e coleções">
        {collector.isError && <Fail text="Há um valor inválido gravado. Corrija abaixo e salve." />}
        {collector.isPlaceholderData ? skeleton : <RuleForm group="rank" fields={RANK_FIELDS} initial={toSettingValues(collector.data ?? DEFAULT_COLLECTOR_SETTINGS)} />}
      </Block>
    </>
  );
}
