-- Tonecos Coins: the cashback writer (grant on delivery, admin RPC path).
--
-- Rule source (owner decision, 2026-12-06; space `sistema-de-coins-tonart`):
-- cashback per order on the CASH value of new pieces delivered -- no
-- freight, no Coins-paid part, no retroactive credit: 5% with 1 received
-- piece, 7% from 3 pieces, 8% from 12 pieces (cap 8%); the plan bonus
-- (10 Coins per piece) REPLACES cashback on the same piece, never adds to
-- it; bonus Coins expire 12 months after the grant. The 25-Coin minimum
-- redemption stays a proposal and is NOT implemented anywhere in this
-- migration. Design: ONDA8-CASHBACK-ESCRITOR-DESENHO-2026-12-21.md;
-- owner decisions D-CB1 (piece count is post-delivery: the pieces of the
-- event being credited already count, so the 3rd piece earns 7% on its
-- own order), D-CB2 (the trigger event is DELIVERED, never payment --
-- full payment is a gate, not the trigger) and D-CB3 (the 30/14/3-day
-- expiry reminders ship in this same act, as its phase 2).
--
-- Until this migration the cashback existed only as display math in the
-- client (`coins-rules-service.ts`); the COINS audit of 2026-12-14 (D2)
-- proved no backend writer existed, so a standalone buyer received
-- nothing. This act is the completion the 20261214120000 header already
-- demanded: "Future bonus credit types (cashback, plan bonus) MUST stamp
-- expires_at the same way when they are written."
--
-- Where the credit is born -- pinned by reading this lineage (addendum
-- to the design, whose step 0 left the avulso delivery event open):
-- this lineage has NO standalone delivery transition. `quotes` cap at
-- answered/archived (20261111204500), `manual_payments` are payments
-- only, `standalone_purchases` exists in no migration of this lineage
-- nor in the pre-migration cluster backup (the admin client's read of
-- it is a dead path), and the only delivered lifecycle is
-- `subscription_deliveries`, which belongs to subscriptions and is
-- served by the sibling bonus trigger. So the writer is born as a
-- function plus an admin RPC -- the design's outcome (ii): the admin's
-- call IS the delivery assertion for a standalone order (standalone
-- sales are confirmed by the admin, exactly like manual payments are
-- registered by the admin). When a real standalone delivery transition
-- exists one day, a trigger on it calls the same private function with
-- no change to gates, values or idempotency.
--
-- The avulso order vehicle in this lineage is the quote: it carries the
-- total (quotes.total_amount), the full-payment state
-- (quotes.payment_status = 'fully_paid', set by the money/Coins payment
-- flows in 20261114150141) and the pieces
-- (quotes.requested_catalog_models, [{slug, quantity}]).
-- * Cash base = total_amount - the Coins part. The Coins part is read
--   from the ledger itself (purchase_spend entries carry
--   reference_key = quote id since 20261114150141, net of their
--   purchase_reversal credits). Quotes carry no freight column in this
--   lineage, so no freight is separable from the total; if freight is
--   ever charged inside total_amount, this base must be revisited --
--   the divergence is named here, not hidden.
-- * reference_key of a cashback entry can NOT be the quote id: the
--   ledger's UNIQUE(user_id, reference_key) is already taken by the
--   quote's purchase_spend whenever the buyer paid part in Coins. The
--   key is therefore derived deterministically from the quote id
--   (private_api.tonecos_cashback_reference_key), which keeps the grant
--   idempotent per quote and collision-free against every other writer.
-- * No retroactivity: the function only answers calls made after its
--   creation; nothing backfills deliveries of the past.
--
-- Discipline mirrors the sibling writer (20261214120000): per-user
-- advisory lock (seed 773042), idempotency by reference key with a
-- named 23505 conflict, fail-closed gates, the 1,000,000 gross balance
-- cap, and expires_at stamped with
-- private_api.tonecos_coin_bonus_expires_at(now()).

-- ---------------------------------------------------------------------
-- 1. The new ledger type: cashback_bonus (credit, delta > 0).
-- ---------------------------------------------------------------------
ALTER TABLE public.tonecos_coin_entries
  DROP CONSTRAINT IF EXISTS tonecos_coin_entries_type_valid,
  ADD CONSTRAINT tonecos_coin_entries_type_valid
    CHECK (entry_type IN (
      'admin_credit', 'purchase_spend', 'refund', 'shipment_bonus',
      'purchase_reversal', 'bonus_reversal', 'legacy_import', 'cashback_bonus'
    )) NOT VALID,
  DROP CONSTRAINT IF EXISTS tonecos_coin_direction_valid,
  ADD CONSTRAINT tonecos_coin_direction_valid
    CHECK (
      (entry_type IN ('purchase_spend', 'bonus_reversal') AND delta < 0)
      OR (entry_type IN ('admin_credit', 'refund', 'shipment_bonus', 'purchase_reversal', 'cashback_bonus') AND delta > 0)
      OR entry_type = 'legacy_import'
    ) NOT VALID;

-- ---------------------------------------------------------------------
-- 2. Settings + level table (server mirror of the client SSOT).
--    system_settings.value is text; the parse mirrors
--    parseSystemSettingNumber (number or numeric string) but strict:
--    a money-like credit fails closed on anything else.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private_api.tonecos_system_setting_number(
  p_key text
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_value text;
BEGIN
  SELECT value INTO v_value FROM public.system_settings WHERE key = p_key;
  IF v_value IS NULL OR btrim(v_value) !~ '^[0-9]+(\.[0-9]+)?$' THEN
    RETURN NULL;
  END IF;
  RETURN btrim(v_value)::numeric;
END;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_system_setting_number(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.tonecos_system_setting_number(text)
  TO service_role;
COMMENT ON FUNCTION private_api.tonecos_system_setting_number(text) IS
  'Strict numeric read of a system_settings text value; NULL when the key is missing or the value is not a plain non-negative number (fail-closed).';

-- The three cashback percents, or NO ROW when the set is incomplete or
-- invalid -- the exact fail-closed posture of buildCoinsRules in the
-- client (partial set throws; the fallback never masks a broken bank).
CREATE OR REPLACE FUNCTION private_api.tonecos_coins_cashback_rules()
RETURNS TABLE (
  base_percent numeric,
  collector_percent numeric,
  legend_percent numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_base numeric := private_api.tonecos_system_setting_number('coins_cashback_base_percent');
  v_collector numeric := private_api.tonecos_system_setting_number('coins_cashback_collector_percent');
  v_legend numeric := private_api.tonecos_system_setting_number('coins_cashback_legend_percent');
BEGIN
  IF v_base IS NULL OR v_collector IS NULL OR v_legend IS NULL THEN
    RETURN;
  END IF;
  IF v_base < 0 OR v_base > 100
     OR v_collector < 0 OR v_collector > 100
     OR v_legend < 0 OR v_legend > 100
     OR v_collector < v_base
     OR v_legend < v_collector THEN
    RETURN;
  END IF;
  base_percent := v_base;
  collector_percent := v_collector;
  legend_percent := v_legend;
  RETURN NEXT;
  RETURN;
END;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_coins_cashback_rules()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.tonecos_coins_cashback_rules()
  TO service_role;
COMMENT ON FUNCTION private_api.tonecos_coins_cashback_rules() IS
  'Cashback percents from system_settings (coins_cashback_base/collector/legend_percent); empty result when the bank set is incomplete or invalid -- callers must fail closed.';

-- Percent for a received-piece count: the percent projection of the
-- client coinsLevels table (0-2 base, 3-11 collector, 12+ legend).
-- Kept as a declared mirror of coins-rules-service.ts; the fixture
-- suite pins the parity piece by piece.
CREATE OR REPLACE FUNCTION private_api.tonecos_cashback_percent_for_pieces(
  p_pieces_received integer,
  p_base_percent numeric,
  p_collector_percent numeric,
  p_legend_percent numeric
)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN p_pieces_received >= 12 THEN p_legend_percent
    WHEN p_pieces_received >= 3 THEN p_collector_percent
    ELSE p_base_percent
  END;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_cashback_percent_for_pieces(integer, numeric, numeric, numeric)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.tonecos_cashback_percent_for_pieces(integer, numeric, numeric, numeric)
  TO service_role;
COMMENT ON FUNCTION private_api.tonecos_cashback_percent_for_pieces(integer, numeric, numeric, numeric) IS
  'Cashback percent for a received-piece count; percent projection of the client coinsLevels table (base < 3, collector 3-11, legend 12+).';

-- ---------------------------------------------------------------------
-- 3. Derived reference key + quote piece count.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private_api.tonecos_cashback_reference_key(
  p_quote_id uuid
)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $function$
  SELECT (
    substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-' || substr(h, 13, 4)
    || '-' || substr(h, 17, 4) || '-' || substr(h, 21, 12)
  )::uuid
    FROM (SELECT md5('tonecos-cashback:' || p_quote_id::text) AS h) s;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_cashback_reference_key(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.tonecos_cashback_reference_key(uuid)
  TO service_role;
COMMENT ON FUNCTION private_api.tonecos_cashback_reference_key(uuid) IS
  'Deterministic ledger reference key for the cashback grant of a quote. Derived (never the quote id itself) because purchase_spend already occupies reference_key = quote id under the ledger unique constraint.';

-- Pieces of a quote: the quantities of requested_catalog_models
-- ([{slug, quantity}], shape enforced at submission). Callers validate
-- the shape before relying on this sum.
CREATE OR REPLACE FUNCTION private_api.tonecos_quote_piece_count(
  p_quote_id uuid
)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(sum((e->>'quantity')::integer), 0)::integer
    FROM public.quotes q
    CROSS JOIN LATERAL jsonb_array_elements(q.requested_catalog_models) AS e
   WHERE q.id = p_quote_id;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_quote_piece_count(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.tonecos_quote_piece_count(uuid)
  TO service_role;
COMMENT ON FUNCTION private_api.tonecos_quote_piece_count(uuid) IS
  'Total pieces (sum of quantities) of a quote''s requested_catalog_models. Assumes the submission-enforced {slug, quantity} shape.';

-- Lenient variant for counting pieces of EARLIER quotes: a historical
-- row whose shape cannot be read contributes zero pieces instead of
-- poisoning every later grant of that customer. The quote being
-- granted always goes through the strict count above -- its own piece
-- count must be exact.
CREATE OR REPLACE FUNCTION private_api.tonecos_quote_piece_count_lenient(
  p_quote_id uuid
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  RETURN private_api.tonecos_quote_piece_count(p_quote_id);
EXCEPTION WHEN SQLSTATE '22023' THEN
  RETURN 0;
END;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_quote_piece_count_lenient(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.tonecos_quote_piece_count_lenient(uuid)
  TO service_role;

-- ---------------------------------------------------------------------
-- 4. The writer. Business gates answer a jsonb outcome with
--    credited=false and a named reason (the record of the refusal);
--    only a missing quote and a reference conflict raise, mirroring
--    the sibling writer and the generic credit/reversal functions.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private_api.grant_tonecos_order_cashback(
  p_quote_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_quote public.quotes%ROWTYPE;
  v_reference_key uuid;
  v_existing public.tonecos_coin_entries%ROWTYPE;
  v_coins_part numeric(12,2);
  v_cash_base numeric(12,2);
  v_event_pieces integer;
  v_model record;
  v_prior_avulso_pieces integer;
  v_subscription_pieces integer;
  v_pieces_received integer;
  v_rules record;
  v_percent numeric;
  v_amount numeric(12,2);
  v_gross numeric(12,2);
  v_balance numeric(12,2);
  v_expires_at timestamptz;
  v_id uuid;
BEGIN
  IF p_quote_id IS NULL THEN
    RAISE EXCEPTION 'Invalid cashback grant request' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quote not found' USING ERRCODE = 'P0002';
  END IF;

  -- Gate: full payment is a gate, never the trigger (D-CB2). The
  -- payment flows set payment_status = 'fully_paid' only when money
  -- plus Coins cover the total (20261114150141).
  IF COALESCE(v_quote.payment_status, '') <> 'fully_paid' THEN
    RETURN jsonb_build_object(
      'credited', false, 'reason', 'quote_not_fully_paid',
      'quote_id', p_quote_id, 'user_id', v_quote.user_id
    );
  END IF;
  IF v_quote.total_amount IS NULL OR v_quote.total_amount <= 0 THEN
    RETURN jsonb_build_object(
      'credited', false, 'reason', 'quote_without_total',
      'quote_id', p_quote_id, 'user_id', v_quote.user_id
    );
  END IF;
  -- Substitution guard (plan bonus replaces cashback, never adds):
  -- a quote with a payment linked to a subscription is not a
  -- standalone order and never earns cashback here.
  IF EXISTS (
    SELECT 1 FROM public.manual_payments mp
     WHERE mp.quote_id = p_quote_id AND mp.subscription_id IS NOT NULL
  ) THEN
    RETURN jsonb_build_object(
      'credited', false, 'reason', 'quote_linked_to_subscription',
      'quote_id', p_quote_id, 'user_id', v_quote.user_id
    );
  END IF;
  -- Pieces of this delivery event, from the submission-enforced
  -- {slug, quantity} shape; a broken shape fails closed and named.
  IF jsonb_typeof(v_quote.requested_catalog_models) <> 'array' THEN
    RAISE EXCEPTION 'Cashback quote models invalid' USING ERRCODE = '22023';
  END IF;
  FOR v_model IN
    SELECT e AS entry FROM jsonb_array_elements(v_quote.requested_catalog_models) AS e
  LOOP
    IF jsonb_typeof(v_model.entry) <> 'object'
       OR (v_model.entry->>'quantity') IS NULL
       OR (v_model.entry->>'quantity') !~ '^[0-9]+$'
       OR (v_model.entry->>'quantity')::integer < 1 THEN
      RAISE EXCEPTION 'Cashback quote models invalid' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  v_event_pieces := private_api.tonecos_quote_piece_count(p_quote_id);
  IF v_event_pieces < 1 THEN
    RETURN jsonb_build_object(
      'credited', false, 'reason', 'quote_without_pieces',
      'quote_id', p_quote_id, 'user_id', v_quote.user_id
    );
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_quote.user_id::text, 773042));

  -- Idempotency: one grant per quote, under the derived key.
  v_reference_key := private_api.tonecos_cashback_reference_key(p_quote_id);
  SELECT * INTO v_existing FROM public.tonecos_coin_entries
   WHERE user_id = v_quote.user_id AND reference_key = v_reference_key;
  IF FOUND THEN
    IF v_existing.entry_type <> 'cashback_bonus' THEN
      RAISE EXCEPTION 'Coins cashback reference conflict' USING ERRCODE = '23505';
    END IF;
    SELECT t.balance INTO v_balance
      FROM private_api.tonecos_coin_wallet_totals(v_quote.user_id, now()) t;
    RETURN jsonb_build_object(
      'credited', true, 'idempotent', true,
      'quote_id', p_quote_id, 'user_id', v_quote.user_id,
      'amount', v_existing.delta, 'balance', v_balance,
      'transaction_id', v_existing.id
    );
  END IF;

  -- Cash base: total minus the Coins part, read from the ledger
  -- (purchase_spend carries reference_key = quote id), net of the
  -- reversals that gave Coins back for this same quote.
  SELECT
    COALESCE((
      SELECT -sum(e.delta) FROM public.tonecos_coin_entries e
       WHERE e.user_id = v_quote.user_id
         AND e.reference_key = p_quote_id
         AND e.entry_type = 'purchase_spend'
    ), 0)
    - COALESCE((
      SELECT sum(r.delta) FROM public.tonecos_coin_entries r
        JOIN public.tonecos_coin_entries o ON o.id = r.reverses_entry_id
       WHERE o.user_id = v_quote.user_id
         AND o.reference_key = p_quote_id
         AND o.entry_type = 'purchase_spend'
         AND r.entry_type = 'purchase_reversal'
    ), 0)
    INTO v_coins_part;
  v_cash_base := round(v_quote.total_amount - v_coins_part, 2);
  IF v_cash_base <= 0 THEN
    RETURN jsonb_build_object(
      'credited', false, 'reason', 'cash_base_not_positive',
      'quote_id', p_quote_id, 'user_id', v_quote.user_id,
      'cash_base', v_cash_base
    );
  END IF;

  -- Received pieces at grant time (D-CB1, post-delivery): subscription
  -- deliveries already delivered/revealed (one piece per delivery;
  -- bonus pieces are gifts, not purchases, and do not count), plus the
  -- pieces of standalone quotes whose grant stands (not reversed),
  -- plus the pieces of THIS event.
  SELECT count(*)::integer INTO v_subscription_pieces
    FROM public.subscription_deliveries d
    JOIN public.subscriptions s ON s.id = d.subscription_id
   WHERE s.user_id = v_quote.user_id
     AND d.status::text IN ('delivered', 'revealed');
  SELECT COALESCE(sum(private_api.tonecos_quote_piece_count_lenient(q.id)), 0)::integer
    INTO v_prior_avulso_pieces
    FROM public.quotes q
   WHERE q.user_id = v_quote.user_id
     AND q.id <> p_quote_id
     AND EXISTS (
       SELECT 1 FROM public.tonecos_coin_entries e
        WHERE e.user_id = v_quote.user_id
          AND e.reference_key = private_api.tonecos_cashback_reference_key(q.id)
          AND e.entry_type = 'cashback_bonus'
          AND NOT EXISTS (
            SELECT 1 FROM public.tonecos_coin_entries r
             WHERE r.reverses_entry_id = e.id
               AND r.entry_type = 'bonus_reversal'
          )
     );
  v_pieces_received := v_subscription_pieces + v_prior_avulso_pieces + v_event_pieces;

  -- Percents fail closed: an incomplete or invalid bank set credits
  -- nothing and names itself in the outcome.
  SELECT * INTO v_rules FROM private_api.tonecos_coins_cashback_rules();
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'credited', false, 'reason', 'cashback_rules_incomplete',
      'quote_id', p_quote_id, 'user_id', v_quote.user_id
    );
  END IF;
  v_percent := private_api.tonecos_cashback_percent_for_pieces(
    v_pieces_received, v_rules.base_percent, v_rules.collector_percent, v_rules.legend_percent
  );
  -- The client credits whole Coins: cashbackCoins is
  -- Math.round((value * percent) / 100). PG round() on numeric with no
  -- scale is half away from zero -- identical to Math.round on the
  -- positive values here. No fractional Coins ever enter the ledger.
  v_amount := round(v_cash_base * v_percent / 100);
  IF v_amount <= 0 THEN
    RETURN jsonb_build_object(
      'credited', false, 'reason', 'cashback_amount_zero',
      'quote_id', p_quote_id, 'user_id', v_quote.user_id,
      'cash_base', v_cash_base, 'percent', v_percent
    );
  END IF;

  -- The generic credit's gross balance cap, same posture: no partial
  -- or silent credit past the cap.
  SELECT COALESCE(sum(delta), 0)::numeric(12,2) INTO v_gross
    FROM public.tonecos_coin_entries WHERE user_id = v_quote.user_id;
  IF v_gross + v_amount > 1000000 THEN
    RETURN jsonb_build_object(
      'credited', false, 'reason', 'balance_cap_exceeded',
      'quote_id', p_quote_id, 'user_id', v_quote.user_id
    );
  END IF;

  v_expires_at := private_api.tonecos_coin_bonus_expires_at(now());
  INSERT INTO public.tonecos_coin_entries(
    user_id, entry_type, delta, reference_key, reason, created_by, expires_at
  )
  VALUES (
    v_quote.user_id, 'cashback_bonus', v_amount, v_reference_key,
    'Cashback Coins · pedido ' || left(p_quote_id::text, 8), v_actor,
    v_expires_at
  )
  RETURNING id INTO v_id;
  SELECT t.balance INTO v_balance
    FROM private_api.tonecos_coin_wallet_totals(v_quote.user_id, now()) t;
  RETURN jsonb_build_object(
    'credited', true, 'idempotent', false,
    'quote_id', p_quote_id, 'user_id', v_quote.user_id,
    'amount', v_amount, 'percent', v_percent,
    'pieces_received', v_pieces_received, 'cash_base', v_cash_base,
    'balance', v_balance, 'transaction_id', v_id,
    'expires_at', v_expires_at
  );
END;
$function$;
REVOKE ALL ON FUNCTION private_api.grant_tonecos_order_cashback(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.grant_tonecos_order_cashback(uuid)
  TO service_role;
COMMENT ON FUNCTION private_api.grant_tonecos_order_cashback(uuid) IS
  'Cashback writer: credits cashback_bonus for a fully paid standalone quote whose delivery the caller asserts (admin RPC today; a future delivery trigger calls this same function). Idempotent per quote under a derived reference key; stamps the 12-month bonus expiry.';

CREATE OR REPLACE FUNCTION public.admin_grant_tonecos_order_cashback(
  p_quote_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  RETURN private_api.grant_tonecos_order_cashback(p_quote_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_grant_tonecos_order_cashback(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_tonecos_order_cashback(uuid) TO authenticated, service_role;
COMMENT ON FUNCTION public.admin_grant_tonecos_order_cashback(uuid) IS
  'Admin-only: assert delivery of a standalone order (quote) and grant its cashback exactly once. The outcome jsonb names the refusal reason when a gate fails closed.';

-- ---------------------------------------------------------------------
-- 5. Reversal: the generic reversal learns the new type. This is the
--    20261214120000 definition verbatim with ONE added branch --
--    cashback_bonus reverses to bonus_reversal under the same
--    spendable-balance guard as shipment_bonus. Nothing else changes.
-- ---------------------------------------------------------------------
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
  ELSIF v_source.entry_type IN ('shipment_bonus', 'cashback_bonus') AND v_source.delta > 0 THEN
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

-- ---------------------------------------------------------------------
-- 6. Reversal pendencies: when a cashback grant must come back
--    (cancellation/chargeback after delivery) but the customer has
--    already spent the Coins, the reversal is NOT forced and NOT
--    silently partial: it becomes a named, visible pendency for the
--    admin. The attempt function is the resolver -- the admin wrapper
--    below serves today; a future cancellation trigger calls the same
--    private function (note: the generic reversal it delegates to
--    still requires an admin auth context, so the automatic path
--    inherits that posture until a future act revisits it).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tonecos_coin_reversal_pendencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.tonecos_coin_entries(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 4 AND 500),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolution_entry_id uuid REFERENCES public.tonecos_coin_entries(id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX IF NOT EXISTS tonecos_coin_reversal_pendencies_open_entry_idx
  ON public.tonecos_coin_reversal_pendencies(entry_id)
  WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS tonecos_coin_reversal_pendencies_user_idx
  ON public.tonecos_coin_reversal_pendencies(user_id, created_at DESC);
ALTER TABLE public.tonecos_coin_reversal_pendencies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tonecos_coin_reversal_pendencies FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tonecos_coin_reversal_pendencies TO authenticated;
GRANT ALL ON public.tonecos_coin_reversal_pendencies TO service_role;
DROP POLICY IF EXISTS tonecos_coin_reversal_pendencies_admin_read
  ON public.tonecos_coin_reversal_pendencies;
CREATE POLICY tonecos_coin_reversal_pendencies_admin_read
  ON public.tonecos_coin_reversal_pendencies FOR SELECT TO authenticated
  USING ((SELECT private_api.is_current_admin()));
COMMENT ON TABLE public.tonecos_coin_reversal_pendencies IS
  'Cashback reversals blocked by the spendable-balance guard, parked as named admin pendencies instead of partial or silent reversals. Resolved by private_api.attempt_tonecos_cashback_reversal.';

CREATE OR REPLACE FUNCTION private_api.attempt_tonecos_cashback_reversal(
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
  v_reversal public.tonecos_coin_entries%ROWTYPE;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_balance numeric(12,2);
  v_pendency_id uuid;
  v_result jsonb;
BEGIN
  IF p_entry_id IS NULL OR char_length(v_reason) < 4 OR char_length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Invalid cashback reversal attempt' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_source FROM public.tonecos_coin_entries WHERE id = p_entry_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Coins entry not found' USING ERRCODE = 'P0002'; END IF;
  IF v_source.entry_type <> 'cashback_bonus' OR v_source.delta <= 0 THEN
    RAISE EXCEPTION 'Entry is not a cashback credit' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_source.user_id::text, 773042));

  -- Already reversed (by any path): close any open pendency with the
  -- reversal that stands and answer idempotently.
  SELECT * INTO v_reversal FROM public.tonecos_coin_entries
   WHERE reverses_entry_id = p_entry_id AND entry_type = 'bonus_reversal';
  IF FOUND THEN
    UPDATE public.tonecos_coin_reversal_pendencies
       SET resolved_at = now(), resolution_entry_id = v_reversal.id
     WHERE entry_id = p_entry_id AND resolved_at IS NULL;
    SELECT t.balance INTO v_balance
      FROM private_api.tonecos_coin_wallet_totals(v_source.user_id, now()) t;
    RETURN jsonb_build_object(
      'status', 'already_reversed', 'idempotent', true,
      'transaction_id', v_reversal.id, 'balance', v_balance
    );
  END IF;

  -- The guard, checked before delegating: when the spendable balance
  -- no longer covers the grant, park a pendency instead of reversing.
  SELECT t.balance INTO v_balance
    FROM private_api.tonecos_coin_wallet_totals(v_source.user_id, now()) t;
  IF v_balance < v_source.delta THEN
    INSERT INTO public.tonecos_coin_reversal_pendencies(
      entry_id, user_id, amount, reason, created_by
    )
    VALUES (v_source.id, v_source.user_id, v_source.delta, v_reason, v_actor)
    ON CONFLICT (entry_id) WHERE resolved_at IS NULL DO NOTHING
    RETURNING id INTO v_pendency_id;
    IF v_pendency_id IS NULL THEN
      SELECT id INTO v_pendency_id FROM public.tonecos_coin_reversal_pendencies
       WHERE entry_id = p_entry_id AND resolved_at IS NULL;
    END IF;
    RETURN jsonb_build_object(
      'status', 'pending', 'pendency_id', v_pendency_id,
      'amount', v_source.delta, 'balance', v_balance
    );
  END IF;

  v_result := private_api.reverse_tonecos_coin_entry(p_entry_id, v_reason);
  UPDATE public.tonecos_coin_reversal_pendencies
     SET resolved_at = now(),
         resolution_entry_id = (v_result->>'transaction_id')::uuid
   WHERE entry_id = p_entry_id AND resolved_at IS NULL;
  RETURN jsonb_build_object(
    'status', 'reversed', 'idempotent', false,
    'transaction_id', v_result->>'transaction_id',
    'balance', v_result->>'balance'
  );
END;
$function$;
REVOKE ALL ON FUNCTION private_api.attempt_tonecos_cashback_reversal(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.attempt_tonecos_cashback_reversal(uuid, text)
  TO service_role;
COMMENT ON FUNCTION private_api.attempt_tonecos_cashback_reversal(uuid, text) IS
  'Reverse a cashback grant when the balance still covers it; otherwise park a named pendency in tonecos_coin_reversal_pendencies. Never reverses partially.';

CREATE OR REPLACE FUNCTION public.admin_attempt_tonecos_cashback_reversal(
  p_entry_id uuid, p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  RETURN private_api.attempt_tonecos_cashback_reversal(p_entry_id, p_reason);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_attempt_tonecos_cashback_reversal(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_attempt_tonecos_cashback_reversal(uuid, text) TO authenticated, service_role;
COMMENT ON FUNCTION public.admin_attempt_tonecos_cashback_reversal(uuid, text) IS
  'Admin-only: attempt the reversal of a cashback grant after cancellation/chargeback; answers reversed, already_reversed or pending (pendency recorded).';

-- ---------------------------------------------------------------------
-- 7. Expiry reminders, phase 2 of this act (D-CB3): candidates +
--    anti-duplicate record for the daily send-coin-expiry-reminders
--    Edge. Bonus lots only (cashback_bonus and shipment_bonus -- the
--    validity rule belongs to bonus Coins, not to this writer alone).
--    A lot is a candidate when its expiry DATE (UTC) is exactly 30, 14
--    or 3 days after the reference date and its FIFO remaining balance
--    is still positive. Recording is the claim: the Edge records first
--    and sends only what it claimed, so a lot yields at most one
--    reminder per band even across overlapping runs (at-most-once; a
--    crash between claim and send loses that one reminder, never
--    duplicates it).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tonecos_coin_expiry_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.tonecos_coin_entries(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  band_days integer NOT NULL CHECK (band_days IN (30, 14, 3)),
  expires_at timestamptz NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tonecos_coin_expiry_reminders_once_per_band UNIQUE (entry_id, band_days)
);
CREATE INDEX IF NOT EXISTS tonecos_coin_expiry_reminders_entry_idx
  ON public.tonecos_coin_expiry_reminders(entry_id);
ALTER TABLE public.tonecos_coin_expiry_reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tonecos_coin_expiry_reminders FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tonecos_coin_expiry_reminders TO authenticated;
GRANT ALL ON public.tonecos_coin_expiry_reminders TO service_role;
DROP POLICY IF EXISTS tonecos_coin_expiry_reminders_admin_read
  ON public.tonecos_coin_expiry_reminders;
CREATE POLICY tonecos_coin_expiry_reminders_admin_read
  ON public.tonecos_coin_expiry_reminders FOR SELECT TO authenticated
  USING ((SELECT private_api.is_current_admin()));
COMMENT ON TABLE public.tonecos_coin_expiry_reminders IS
  'One row per (bonus lot, band) reminder claimed by send-coin-expiry-reminders; the unique constraint is the anti-duplicate guard. sent_at records the claim/send instant.';

CREATE OR REPLACE FUNCTION private_api.tonecos_coin_expiry_reminder_candidates(
  p_at timestamptz DEFAULT now()
)
RETURNS TABLE (
  entry_id uuid,
  user_id uuid,
  email text,
  expires_at timestamptz,
  band_days integer,
  remaining numeric(12,2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  r record;
  v_remaining numeric(12,2);
BEGIN
  FOR r IN
    SELECT e.id, e.user_id, e.expires_at,
           ((e.expires_at AT TIME ZONE 'UTC')::date
            - (p_at AT TIME ZONE 'UTC')::date) AS days_left
      FROM public.tonecos_coin_entries e
     WHERE e.entry_type IN ('cashback_bonus', 'shipment_bonus')
       AND e.delta > 0
       AND e.expires_at IS NOT NULL
       AND e.expires_at > p_at
       AND ((e.expires_at AT TIME ZONE 'UTC')::date
            - (p_at AT TIME ZONE 'UTC')::date) IN (30, 14, 3)
  LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.tonecos_coin_expiry_reminders m
       WHERE m.entry_id = r.id AND m.band_days = r.days_left
    );
    SELECT l.remaining INTO v_remaining
      FROM private_api.tonecos_coin_lot_balances(r.user_id, p_at) l
     WHERE l.credit_entry_id = r.id;
    CONTINUE WHEN v_remaining IS NULL OR v_remaining <= 0;
    entry_id := r.id;
    user_id := r.user_id;
    SELECT p.email INTO email FROM public.profiles p WHERE p.id = r.user_id;
    expires_at := r.expires_at;
    band_days := r.days_left;
    remaining := v_remaining;
    RETURN NEXT;
  END LOOP;
  RETURN;
END;
$function$;
REVOKE ALL ON FUNCTION private_api.tonecos_coin_expiry_reminder_candidates(timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.tonecos_coin_expiry_reminder_candidates(timestamptz)
  TO service_role;
COMMENT ON FUNCTION private_api.tonecos_coin_expiry_reminder_candidates(timestamptz) IS
  'Bonus lots (cashback_bonus, shipment_bonus) whose expiry date is exactly 30, 14 or 3 days after the reference date, with positive FIFO remaining and no reminder recorded for that band yet.';

CREATE OR REPLACE FUNCTION private_api.record_tonecos_coin_expiry_reminder(
  p_entry_id uuid, p_band_days integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_entry public.tonecos_coin_entries%ROWTYPE;
  v_id uuid;
BEGIN
  IF p_band_days IS NULL OR p_band_days NOT IN (30, 14, 3) THEN
    RAISE EXCEPTION 'Invalid reminder band' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_entry FROM public.tonecos_coin_entries WHERE id = p_entry_id;
  IF NOT FOUND
     OR v_entry.entry_type NOT IN ('cashback_bonus', 'shipment_bonus')
     OR v_entry.expires_at IS NULL THEN
    RAISE EXCEPTION 'Coin entry is not a remindable bonus lot' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.tonecos_coin_expiry_reminders(entry_id, user_id, band_days, expires_at)
  VALUES (v_entry.id, v_entry.user_id, p_band_days, v_entry.expires_at)
  ON CONFLICT (entry_id, band_days) DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id IS NOT NULL;
END;
$function$;
REVOKE ALL ON FUNCTION private_api.record_tonecos_coin_expiry_reminder(uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private_api.record_tonecos_coin_expiry_reminder(uuid, integer)
  TO service_role;
COMMENT ON FUNCTION private_api.record_tonecos_coin_expiry_reminder(uuid, integer) IS
  'Claim a (lot, band) reminder: true when this call recorded it (the caller sends), false when it was already recorded. Claim-before-send keeps reminders at-most-once.';

-- Public wrappers for the reminder Edge (service role only -- the
-- candidates carry every customer''s e-mail).
CREATE OR REPLACE FUNCTION public.tonecos_coin_expiry_reminder_candidates()
RETURNS TABLE (
  entry_id uuid,
  user_id uuid,
  email text,
  expires_at timestamptz,
  band_days integer,
  remaining numeric(12,2)
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT * FROM private_api.tonecos_coin_expiry_reminder_candidates(now());
$function$;
REVOKE ALL ON FUNCTION public.tonecos_coin_expiry_reminder_candidates()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tonecos_coin_expiry_reminder_candidates()
  TO service_role;

CREATE OR REPLACE FUNCTION public.record_tonecos_coin_expiry_reminder(
  p_entry_id uuid, p_band_days integer
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private_api.record_tonecos_coin_expiry_reminder(p_entry_id, p_band_days);
$function$;
REVOKE ALL ON FUNCTION public.record_tonecos_coin_expiry_reminder(uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_tonecos_coin_expiry_reminder(uuid, integer)
  TO service_role;

notify pgrst, 'reload schema';
