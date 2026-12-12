-- TONART — valores comerciais oficiais (SSOT: decisão do dono, 06/12/2026)
-- PREPARADO, NÃO APLICADO. O dono aplica pelo SQL Editor do Supabase
-- (ou preenche os mesmos valores em Admin > Configurações).
-- Nada aqui foi executado no banco por nenhum agente.
--
-- Entrada escalonada da pré-venda (substitui o 50% e o R$ 50 fixo):
--   até R$ 500        -> R$ 50
--   R$ 501 a R$ 1.500 -> R$ 100
--   acima de R$ 1.500 -> R$ 200
-- Coins: cashback 5% base, 7% a partir de 3 peças, 8% a partir de 12 peças;
-- teto de uso 40% do valor da peça; bônus do plano 10 Coins por peça.
--
-- Ajuste os nomes de tabela/coluna ao seu schema de system_settings
-- (tabela: system_settings; colunas: key, value) antes de executar.

insert into system_settings (key, value) values
  ('deposit_tier_1_max_price', '500'),
  ('deposit_tier_1_amount', '50'),
  ('deposit_tier_2_max_price', '1500'),
  ('deposit_tier_2_amount', '100'),
  ('deposit_tier_3_amount', '200'),
  ('coins_cashback_base_percent', '5'),
  ('coins_cashback_collector_percent', '7'),
  ('coins_cashback_legend_percent', '8'),
  ('coins_usage_cap_percent', '40'),
  ('coins_plan_bonus_per_piece', '10')
on conflict (key) do update set value = excluded.value;
