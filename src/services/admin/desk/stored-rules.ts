import { supabase } from "@/integrations/supabase/client";
import { getLocalFallbackSettings } from "@/services/commercial/tonart-commercial-fallback";
import {
  DEFAULT_COLLECTOR_SETTINGS,
  toSettingValues,
} from "@/services/collector/collector-settings-service";
import { isDeskExample } from "./example-mode";
import {
  COINS_FIELDS,
  DEPOSIT_FIELDS,
  type RuleField,
  type RuleGroup,
} from "./site-rules";

export type RuleValues = Record<RuleGroup, Record<string, string>>;

/**
 * O que o painel de regras põe no formulário: o valor gravado e, só para a
 * chave que ainda não existe no banco, o padrão do projeto.
 */
export function ruleValues(stored: ReadonlyMap<string, string>): RuleValues {
  const standard = getLocalFallbackSettings();
  const group = (fields: RuleField[]) =>
    Object.fromEntries(
      fields.map(({ key }) => [
        key,
        stored.get(key) ?? String(standard.get(key) ?? ""),
      ]),
    );
  return {
    coins: group(COINS_FIELDS),
    deposit: group(DEPOSIT_FIELDS),
    rank: Object.fromEntries(
      Object.entries(toSettingValues(DEFAULT_COLLECTOR_SETTINGS)).map(
        ([key, value]) => [key, stored.get(key) ?? value],
      ),
    ),
  };
}

/**
 * Lê as regras gravadas. Diferente da loja, aqui a falha de leitura é erro: um
 * formulário com o padrão no lugar do valor real, salvo, apagaria a regra.
 */
export async function fetchRuleValues(): Promise<RuleValues> {
  if (isDeskExample()) return ruleValues(new Map());
  const keys = Object.values(ruleValues(new Map())).flatMap(Object.keys);
  const { data, error } = await supabase
    .from("system_settings")
    .select("key, value")
    .in("key", keys);
  if (error) throw new Error(`Falha ao ler as regras: ${error.message}`);
  return ruleValues(
    new Map((data ?? []).map((row) => [row.key, String(row.value)])),
  );
}
