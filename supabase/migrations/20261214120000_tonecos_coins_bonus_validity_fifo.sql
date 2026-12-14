-- Tonecos Coins: bonus validity (12 months) and FIFO spend order.
--
-- Rule source (space `sistema-de-coins-tonart`, labels measured live by the
-- COINS-2 audit on 2026-12-14): purchased Coins never expire; bonus Coins
-- expire 12 months after they are granted; spending consumes the oldest
-- Coins first (FIFO). Until this migration none of that existed in the
-- backend: the ledger had no expiry column and every balance was a plain
-- sum(delta), so a lapsed bonus would have stayed spendable forever.
--
-- Design, following the phase-2/SSOT ledger rules (append-only ledger, no
-- cached mutable balance, per-user advisory lock, idempotent mutations):
-- * `expires_at` is stamped when a credit is written. NULL means the lot
--   never expires. Only credit entries (delta > 0) may carry an expiry.
-- * Which credits expire is decided at the origin, never re-derived later:
--   the shipment-bonus trigger stamps bonus lots with
--   private_api.tonecos_coin_bonus_expires_at(grant time); admin credits,
--   refunds and legacy imports are money-like/manual and never expire;
--   a purchase reversal re-credits what its spend consumed and keeps the
--   earliest expiry among the consumed lots, so reversing a spend can
--   never launder expiring bonus Coins into non-expiring ones. Future
--   bonus credit types (cashback, plan bonus) MUST stamp expires_at the
--   same way when they are written.
-- * Remaining per-lot balances are derived by replaying the ledger in
--   (created_at, id) order: each debit consumes the oldest lots that were
--   still unexpired at the debit's own timestamp (a debit can never spend
--   a lot that had already lapsed). private_api.tonecos_coin_lot_balances
--   is the single implementation of that replay; wallet totals, the FIFO
--   spend plan and the reversal stamp all read from it.
-- * Balances become spendable balances:
--   balance = total_earned - total_spent - total_expired, with
--   total_expired and next_expiry_at reported next to the gross totals.
--
-- Backfill: existing shipment_bonus lots receive expires_at = created_at
-- + 12 months (the type exists only since 2026-11-15, so no live lot is
-- retroactively expired by this migration). Every other existing entry
-- keeps expires_at NULL (never expires).
--
-- No spend path is enabled here: quotes stay Coins-ineligible and the
-- commerce gates stay off. private_api.tonecos_coin_fifo_plan is the
-- allocation the future spend mutation must apply when redemption opens.

ALTER TABLE public.tonecos_coin_entries
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

ALTER TABLE public.tonecos_coin_entries
  DROP CONSTRAINT IF EXISTS tonecos_coin_entries_expiry_valid,
  ADD CONSTRAINT tonecos_coin_entries_expiry_valid
    CHECK (expires_at IS NULL OR delta > 0) NOT VALID;

CREATE INDEX IF NOT EXISTS tonecos_coin_entries_expiry_idx
  ON public.tonecos_coin_entries(user_id, expires_at)
  WHERE expires_at IS NOT NULL;

UPDATE public.tonecos_coin_entries
   SET expires_at = created_at + interval '12 months'
 WHERE entry_type = 'shipment_bonus'
   AND delta > 0
   AND expires_at IS NULL;

COMMENT ON COLUMN public.tonecos_coin_entries.expires_at IS
  'Credit lot expiry. NULL = never expires (purchased, manual and money-like credits). Bonus lots are stamped at grant time with grant + 12 months.';

-- The single definition of the bonus validity window: 12 months from grant.
CREATE OR REPLACE FUNCTION private_api.tonecos_coin_bonus_expires_at(
  p_granted_at timestamptz
)
RETURNS timestamptz
LANGUAGE sql
STABLE
SET search_path = ''
AS $function$
  SELECT p_granted_at + interval '12 months';
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_coin_bonus_expires_at(timestamptz)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.tonecos_coin_bonus_expires_at(timestamptz)
  TO authenticated, service_role;
COMMENT ON FUNCTION private_api.tonecos_coin_bonus_expires_at(timestamptz) IS
  'Bonus Coins validity window: a bonus lot expires 12 months after its grant timestamp.';

-- Replay the immutable ledger and derive the remaining amount of every
-- credit lot at p_at. Debits consume lots oldest-first (FIFO); a debit
-- only consumes lots still unexpired at the debit's own timestamp.
-- p_exclude_entry_id removes one entry from the replay, which is how the
-- reversal stamp inspects the lots exactly as they stood just before a
-- given spend (entries sharing the spend timestamp are still replayed;
-- the stamp is an expiry bound, never an extension, so this stays safe).
CREATE OR REPLACE FUNCTION private_api.tonecos_coin_lot_balances(
  p_user_id uuid,
  p_at timestamptz,
  p_exclude_entry_id uuid DEFAULT NULL
)
RETURNS TABLE (
  credit_entry_id uuid,
  credited_at timestamptz,
  expires_at timestamptz,
  remaining numeric(12,2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  r record;
  v_ids uuid[] := '{}';
  v_credited timestamptz[] := '{}';
  v_expires timestamptz[] := '{}';
  v_remaining numeric(12,2)[] := '{}';
  v_need numeric(12,2);
  v_take numeric(12,2);
  i integer;
BEGIN
  IF p_user_id IS NULL OR p_at IS NULL THEN
    RAISE EXCEPTION 'Invalid coin lot request' USING ERRCODE = '22023';
  END IF;
  IF (SELECT auth.uid()) IS NOT NULL
     AND p_user_id <> (SELECT auth.uid())
     AND NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  FOR r IN
    SELECT e.id, e.delta, e.created_at, e.expires_at
      FROM public.tonecos_coin_entries e
     WHERE e.user_id = p_user_id
       AND e.created_at <= p_at
       AND (p_exclude_entry_id IS NULL OR e.id <> p_exclude_entry_id)
     ORDER BY e.created_at ASC, e.id ASC
  LOOP
    IF r.delta > 0 THEN
      v_ids := array_append(v_ids, r.id);
      v_credited := array_append(v_credited, r.created_at);
      v_expires := array_append(v_expires, r.expires_at);
      v_remaining := array_append(v_remaining, r.delta);
    ELSE
      v_need := -r.delta;
      i := 1;
      WHILE v_need > 0 AND i <= COALESCE(array_length(v_remaining, 1), 0) LOOP
        IF v_remaining[i] > 0
           AND (v_expires[i] IS NULL OR v_expires[i] > r.created_at) THEN
          v_take := LEAST(v_remaining[i], v_need);
          v_remaining[i] := v_remaining[i] - v_take;
          v_need := v_need - v_take;
        END IF;
        i := i + 1;
      END LOOP;
      -- A remainder here means history debited more than the lots eligible
      -- at that moment; spend mutations validate availability before
      -- writing, so a well-formed ledger never reaches it. Lots never go
      -- negative either way.
    END IF;
  END LOOP;

  RETURN QUERY
  SELECT v_ids[s], v_credited[s], v_expires[s], v_remaining[s]
    FROM generate_series(1, COALESCE(array_length(v_remaining, 1), 0)) AS s
   WHERE v_remaining[s] > 0
   ORDER BY 2 ASC, 1 ASC;
END;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_coin_lot_balances(uuid, timestamptz, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.tonecos_coin_lot_balances(uuid, timestamptz, uuid)
  TO authenticated, service_role;
COMMENT ON FUNCTION private_api.tonecos_coin_lot_balances(uuid, timestamptz, uuid) IS
  'Derived per-lot remaining balances by FIFO replay of the immutable ledger; debits consume the oldest lots unexpired at the debit timestamp. Owner, admin or service callers only.';

-- Spendable wallet totals derived from the lot replay at p_at: balance is
-- what can still be spent, total_expired is the unconsumed amount whose
-- validity already lapsed, next_expiry_at is the earliest future expiry
-- among lots that still hold value.
CREATE OR REPLACE FUNCTION private_api.tonecos_coin_wallet_totals(
  p_user_id uuid,
  p_at timestamptz DEFAULT now()
)
RETURNS TABLE (
  balance numeric(12,2),
  total_expired numeric(12,2),
  next_expiry_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT
    COALESCE(sum(l.remaining) FILTER (WHERE l.expires_at IS NULL OR l.expires_at > p_at), 0)::numeric(12,2),
    COALESCE(sum(l.remaining) FILTER (WHERE l.expires_at IS NOT NULL AND l.expires_at <= p_at), 0)::numeric(12,2),
    min(l.expires_at) FILTER (WHERE l.expires_at IS NOT NULL AND l.expires_at > p_at)
  FROM private_api.tonecos_coin_lot_balances(p_user_id, p_at) l;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_coin_wallet_totals(uuid, timestamptz)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.tonecos_coin_wallet_totals(uuid, timestamptz)
  TO authenticated, service_role;
COMMENT ON FUNCTION private_api.tonecos_coin_wallet_totals(uuid, timestamptz) IS
  'Spendable balance, lapsed total and next expiry for a wallet, derived from the FIFO lot replay. Access is guarded inside tonecos_coin_lot_balances.';

-- The FIFO allocation a spend of p_amount would consume at p_at: oldest
-- unexpired lots first. Returns fewer Coins than requested when the
-- spendable balance is insufficient; the spend mutation must compare the
-- allocated total before writing its debit.
CREATE OR REPLACE FUNCTION private_api.tonecos_coin_fifo_plan(
  p_user_id uuid,
  p_amount numeric(12,2),
  p_at timestamptz DEFAULT now()
)
RETURNS TABLE (
  credit_entry_id uuid,
  expires_at timestamptz,
  amount numeric(12,2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  lot record;
  v_need numeric(12,2) := p_amount;
  v_take numeric(12,2);
BEGIN
  IF p_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Invalid coin spend amount' USING ERRCODE = '22023';
  END IF;
  IF (SELECT auth.uid()) IS NOT NULL
     AND p_user_id <> (SELECT auth.uid())
     AND NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  FOR lot IN
    SELECT l.credit_entry_id, l.expires_at, l.remaining
      FROM private_api.tonecos_coin_lot_balances(p_user_id, p_at) l
     WHERE l.expires_at IS NULL OR l.expires_at > p_at
     ORDER BY l.credited_at ASC, l.credit_entry_id ASC
  LOOP
    EXIT WHEN v_need <= 0;
    v_take := LEAST(lot.remaining, v_need);
    credit_entry_id := lot.credit_entry_id;
    expires_at := lot.expires_at;
    amount := v_take;
    RETURN NEXT;
    v_need := v_need - v_take;
  END LOOP;
  RETURN;
END;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_coin_fifo_plan(uuid, numeric, timestamptz)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.tonecos_coin_fifo_plan(uuid, numeric, timestamptz)
  TO authenticated, service_role;
COMMENT ON FUNCTION private_api.tonecos_coin_fifo_plan(uuid, numeric, timestamptz) IS
  'FIFO allocation plan for a prospective Coins spend: oldest unexpired lots first; may allocate less than requested when the spendable balance is insufficient.';

-- The customer balance becomes the spendable balance. Gross totals stay
-- historical (every credit ever granted, every debit ever written) and
-- the lapsed total closes the identity:
-- balance = total_earned - total_spent - total_expired.
CREATE OR REPLACE FUNCTION public.get_my_tonecos_coin_balance()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  WITH totals AS (
    SELECT * FROM private_api.tonecos_coin_wallet_totals((SELECT auth.uid()), now())
  )
  SELECT jsonb_build_object(
    'balance', (SELECT balance FROM totals),
    'total_earned', COALESCE(sum(e.delta) FILTER (WHERE e.delta > 0), 0)::numeric(12,2),
    'total_spent', COALESCE(-sum(e.delta) FILTER (WHERE e.delta < 0), 0)::numeric(12,2),
    'total_expired', (SELECT total_expired FROM totals),
    'next_expiry_at', (SELECT next_expiry_at FROM totals),
    'entry_count', count(*)::bigint,
    'updated_at', max(e.created_at)
  )
  FROM public.tonecos_coin_entries e
  WHERE e.user_id = (SELECT auth.uid());
$function$;
REVOKE ALL ON FUNCTION public.get_my_tonecos_coin_balance() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_tonecos_coin_balance() TO authenticated, service_role;

-- The admin customer view reports the same spendable wallet.
CREATE OR REPLACE FUNCTION public.tonart_admin_customer_coins_balance(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_totals record;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_user_id) THEN
    RAISE EXCEPTION 'Customer profile not found' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO v_totals FROM private_api.tonecos_coin_wallet_totals(p_user_id, now());
  RETURN (
    SELECT jsonb_build_object(
      'balance', v_totals.balance,
      'total_earned', COALESCE(sum(e.delta) FILTER (WHERE e.delta > 0), 0)::numeric(12,2),
      'total_spent', COALESCE(-sum(e.delta) FILTER (WHERE e.delta < 0), 0)::numeric(12,2),
      'total_expired', v_totals.total_expired,
      'next_expiry_at', v_totals.next_expiry_at,
      'entry_count', count(*)::bigint,
      'updated_at', max(e.created_at)
    )
    FROM public.tonecos_coin_entries e WHERE e.user_id = p_user_id
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.tonart_admin_customer_coins_balance(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tonart_admin_customer_coins_balance(uuid) TO authenticated, service_role;

-- Admin crediting reports the spendable wallet balance; the gross
-- ledger cap check is unchanged. Admin credits are manual/money-like
-- and are written without expires_at (they never expire).
CREATE OR REPLACE FUNCTION private_api.credit_tonecos_coins(
  p_user_id uuid, p_amount integer, p_reference_key uuid, p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_existing public.tonecos_coin_entries%ROWTYPE;
  v_current numeric(12,2);
  v_balance numeric(12,2);
  v_id uuid;
BEGIN
  IF v_actor IS NULL OR NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_reference_key IS NULL
     OR p_amount IS NULL OR p_amount < 1 OR p_amount > 10000
     OR char_length(v_reason) < 4 OR char_length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Invalid coin credit request' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Coin recipient not found' USING ERRCODE = 'P0002';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 773042));
  SELECT * INTO v_existing FROM public.tonecos_coin_entries
   WHERE user_id = p_user_id AND reference_key = p_reference_key;
  IF FOUND THEN
    IF v_existing.entry_type <> 'admin_credit' OR v_existing.delta <> p_amount OR v_existing.reason <> v_reason THEN
      RAISE EXCEPTION 'Coin credit reference conflicts with different request' USING ERRCODE = '23505';
    END IF;
    SELECT t.balance INTO v_current
      FROM private_api.tonecos_coin_wallet_totals(p_user_id, now()) t;
    RETURN jsonb_build_object(
      'user_id', p_user_id, 'credited', p_amount, 'balance', v_current,
      'transaction_id', v_existing.id, 'idempotent', true
    );
  END IF;
  SELECT COALESCE(sum(delta), 0)::numeric(12,2) INTO v_current
    FROM public.tonecos_coin_entries WHERE user_id = p_user_id;
  IF v_current + p_amount > 1000000 THEN
    RAISE EXCEPTION 'Coin balance cap exceeded' USING ERRCODE = '22003';
  END IF;
  INSERT INTO public.tonecos_coin_entries(user_id, entry_type, delta, reference_key, reason, created_by)
  VALUES (p_user_id, 'admin_credit', p_amount, p_reference_key, v_reason, v_actor)
  RETURNING id INTO v_id;
  SELECT t.balance INTO v_balance
    FROM private_api.tonecos_coin_wallet_totals(p_user_id, now()) t;
  RETURN jsonb_build_object(
    'user_id', p_user_id, 'credited', p_amount, 'balance', v_balance,
    'transaction_id', v_id, 'idempotent', false
  );
END;
$function$;
REVOKE ALL ON FUNCTION private_api.credit_tonecos_coins(uuid, integer, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.credit_tonecos_coins(uuid, integer, uuid, text) TO authenticated, service_role;

-- Reversals guard on the spendable balance instead of the gross sum,
-- and a purchase reversal inherits the earliest expiry of the lots its
-- spend consumed (see the stamp loop inside). Bonus reversals are
-- debits and never carry an expiry.
CREATE OR REPLACE FUNCTION private_api.reverse_tonecos_coin_entry(
  p_entry_id uuid, p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_source public.tonecos_coin_entries%ROWTYPE;
  v_existing public.tonecos_coin_entries%ROWTYPE;
  v_type text;
  v_delta numeric(12,2);
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_balance numeric(12,2);
  v_stamp timestamptz;
  v_need numeric(12,2);
  v_take numeric(12,2);
  lot record;
  v_id uuid;
BEGIN
  IF v_actor IS NULL OR NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_entry_id IS NULL OR char_length(v_reason) < 4 OR char_length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Invalid Coins reversal request' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_source FROM public.tonecos_coin_entries WHERE id = p_entry_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Coins entry not found' USING ERRCODE = 'P0002'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_source.user_id::text, 773042));
  SELECT * INTO v_existing FROM public.tonecos_coin_entries WHERE reverses_entry_id = p_entry_id;
  IF FOUND THEN
    IF v_existing.reason <> v_reason THEN
      RAISE EXCEPTION 'Coins reversal reference conflicts with different request' USING ERRCODE = '23505';
    END IF;
    SELECT t.balance INTO v_balance
      FROM private_api.tonecos_coin_wallet_totals(v_source.user_id, now()) t;
    RETURN jsonb_build_object(
      'transaction_id', v_existing.id, 'balance', v_balance, 'idempotent', true
    );
  END IF;
  IF v_source.entry_type = 'purchase_spend' AND v_source.delta < 0 THEN
    v_type := 'purchase_reversal';
    v_delta := -v_source.delta;
    -- The reversal re-credits the lots the spend consumed (FIFO replay
    -- without the spend itself) and inherits the earliest expiry among
    -- them: a reversal can restore validity, never extend it.
    v_need := v_delta;
    FOR lot IN
      SELECT l.expires_at, l.remaining
        FROM private_api.tonecos_coin_lot_balances(
          v_source.user_id, v_source.created_at, v_source.id
        ) l
       WHERE l.expires_at IS NULL OR l.expires_at > v_source.created_at
       ORDER BY l.credited_at ASC, l.credit_entry_id ASC
    LOOP
      EXIT WHEN v_need <= 0;
      v_take := LEAST(lot.remaining, v_need);
      IF v_take > 0 AND lot.expires_at IS NOT NULL
         AND (v_stamp IS NULL OR lot.expires_at < v_stamp) THEN
        v_stamp := lot.expires_at;
      END IF;
      v_need := v_need - v_take;
    END LOOP;
  ELSIF v_source.entry_type = 'shipment_bonus' AND v_source.delta > 0 THEN
    v_type := 'bonus_reversal';
    v_delta := -v_source.delta;
  ELSE
    RAISE EXCEPTION 'Coins entry type is not reversible' USING ERRCODE = '22023';
  END IF;
  SELECT t.balance INTO v_balance
    FROM private_api.tonecos_coin_wallet_totals(v_source.user_id, now()) t;
  IF v_balance + v_delta < 0 THEN
    RAISE EXCEPTION 'Coins reversal would create a negative wallet balance' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.tonecos_coin_entries(
    user_id, entry_type, delta, reference_key, reverses_entry_id, reason, created_by, expires_at
  )
  VALUES (
    v_source.user_id, v_type, v_delta, gen_random_uuid(), p_entry_id, v_reason, v_actor, v_stamp
  )
  RETURNING id INTO v_id;
  SELECT t.balance INTO v_balance
    FROM private_api.tonecos_coin_wallet_totals(v_source.user_id, now()) t;
  RETURN jsonb_build_object(
    'transaction_id', v_id, 'balance', v_balance, 'idempotent', false
  );
END;
$function$;
REVOKE ALL ON FUNCTION private_api.reverse_tonecos_coin_entry(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.reverse_tonecos_coin_entry(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_reverse_tonecos_coin_entry(
  p_entry_id uuid, p_reason text
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private_api.reverse_tonecos_coin_entry(p_entry_id, p_reason);
$function$;
REVOKE ALL ON FUNCTION public.admin_reverse_tonecos_coin_entry(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reverse_tonecos_coin_entry(uuid, text) TO authenticated, service_role;

-- Grant exactly once on each confirmed actual shipment for fully paid
-- PIX contracts (contract, caps and idempotency unchanged). The bonus
-- lot is now stamped with its 12-month expiry at grant time.
CREATE OR REPLACE FUNCTION private_api.grant_tonecos_subscription_shipment_bonus()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_subscription public.subscriptions%ROWTYPE;
  v_per_shipment numeric(12,2);
  v_bonus_cap numeric(12,2);
  v_already_granted numeric(12,2);
  v_bonus numeric(12,2);
  v_existing public.tonecos_coin_entries%ROWTYPE;
BEGIN
  IF NEW.status::text NOT IN ('shipped', 'delivered')
     OR OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;
  SELECT * INTO v_subscription FROM public.subscriptions
   WHERE id = NEW.subscription_id;
  IF NOT FOUND OR v_subscription.plan_snapshot IS NULL
     OR v_subscription.payment_status::text <> 'paid'
     OR lower(COALESCE(v_subscription.payment_method, '')) <> 'pix'
     OR lower(COALESCE(v_subscription.plan_snapshot->>'payment_method', '')) <> 'pix'
     OR v_subscription.plan_snapshot->>'payment_type' <> 'one_time'
     OR v_subscription.total_paid IS DISTINCT FROM (v_subscription.plan_snapshot->>'total_price_brl')::numeric THEN
    RETURN NEW;
  END IF;
  v_per_shipment := COALESCE((v_subscription.plan_snapshot->>'coin_bonus_per_shipment')::numeric, 0);
  v_bonus_cap := COALESCE((v_subscription.plan_snapshot->>'coin_bonus_cap')::numeric, 0);
  IF v_per_shipment <= 0 OR v_bonus_cap < v_per_shipment THEN RETURN NEW; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_subscription.user_id::text, 773042));
  SELECT * INTO v_existing FROM public.tonecos_coin_entries
   WHERE user_id = v_subscription.user_id AND reference_key = NEW.id;
  IF FOUND THEN
    IF v_existing.entry_type <> 'shipment_bonus' THEN
      RAISE EXCEPTION 'Coins shipment bonus reference conflict' USING ERRCODE = '23505';
    END IF;
    RETURN NEW;
  END IF;

  SELECT COALESCE(sum(entry.delta), 0)::numeric(12,2)
       + COALESCE((
           SELECT sum(reversal.delta)
             FROM public.tonecos_coin_entries reversal
             JOIN public.tonecos_coin_entries original ON original.id = reversal.reverses_entry_id
             JOIN public.subscription_deliveries source_delivery ON source_delivery.id = original.reference_key
            WHERE original.user_id = v_subscription.user_id
              AND original.entry_type = 'shipment_bonus'
              AND reversal.entry_type = 'bonus_reversal'
              AND source_delivery.subscription_id = v_subscription.id
         ), 0)
    INTO v_already_granted
    FROM public.tonecos_coin_entries entry
    JOIN public.subscription_deliveries source_delivery ON source_delivery.id = entry.reference_key
   WHERE entry.user_id = v_subscription.user_id
     AND entry.entry_type = 'shipment_bonus'
     AND source_delivery.subscription_id = v_subscription.id;
  v_bonus := LEAST(v_per_shipment, GREATEST(v_bonus_cap - v_already_granted, 0));
  IF v_bonus <= 0 THEN RETURN NEW; END IF;

  INSERT INTO public.tonecos_coin_entries(
    user_id, entry_type, delta, reference_key, reason, created_by, expires_at
  )
  VALUES (
    v_subscription.user_id, 'shipment_bonus', v_bonus, NEW.id,
    'Bônus Coins PIX · envio ' || left(NEW.id::text, 8), NULL,
    private_api.tonecos_coin_bonus_expires_at(now())
  );
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private_api.grant_tonecos_subscription_shipment_bonus()
  FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS grant_tonecos_subscription_shipment_bonus ON public.subscription_deliveries;
CREATE TRIGGER grant_tonecos_subscription_shipment_bonus
AFTER UPDATE OF status ON public.subscription_deliveries
FOR EACH ROW EXECUTE FUNCTION private_api.grant_tonecos_subscription_shipment_bonus();

notify pgrst, 'reload schema';
