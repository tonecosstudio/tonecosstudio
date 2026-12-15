-- F-03: subscriptions.plan_type ganha o mesmo vocabulario fechado que o
-- trigger de subscription_plans ja impoe na origem
-- (avulso/trimestral/semestral/anual = faixas de 1/3/6/12 pecas).
-- A coluna e uma copia desnormalizada do plano; ate aqui era text livre e a
-- integridade era detectada por drift na geracao de entregas. A CHECK torna
-- o vocabulario declarativo e auditavel (suite RLS, cenario 18).
-- Producao: subscriptions = 0 linhas na foto baseline; o pre-check abaixo
-- falha alto se qualquer linha fora do conjunto existir no dia da aplicacao.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM public.subscriptions
     WHERE plan_type IS NOT NULL
       AND lower(btrim(plan_type)) NOT IN ('avulso', 'trimestral', 'semestral', 'anual')
  ) THEN
    RAISE EXCEPTION 'F03_PRECHECK_FAILED: subscriptions.plan_type fora do vocabulario canonico';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'subscriptions_plan_type_valid'
       AND conrelid = 'public.subscriptions'::regclass
  ) THEN
    ALTER TABLE public.subscriptions
      ADD CONSTRAINT subscriptions_plan_type_valid
      CHECK (
        plan_type IS NULL
        OR lower(btrim(plan_type)) IN ('avulso', 'trimestral', 'semestral', 'anual')
      );
  END IF;
END $$;
