-- TONART pre-orders: replace the fixed R$50 deposit with the tiered deposit
-- decided by the owner on 06/12/2026 (space "Sistema de Coins TONART",
-- section "Entrada escalonada"; docs/TONART-COMMERCIAL-SETTINGS.sql):
--   total up to R$ 500.00            -> deposit R$ 50.00
--   total R$ 500.01 to R$ 1,500.00   -> deposit R$ 100.00
--   total above R$ 1,500.00          -> deposit R$ 200.00
--
-- The client already computes the deposit from these tiers
-- (src/services/pricing/pricing-settings-service.ts, used by the admin quote
-- page preview), but the database kept the pre-decision fixed R$50: the
-- quotes constraint tonecos_preorder_deposit_fixed and every pre-order
-- payment RPC rejected any deposit other than exactly 50, so a tiered
-- deposit of R$100 or R$200 could never be charged.
--
-- This migration makes private_api.tonecos_deposit_for_total(numeric) the
-- single server-side authority for the rule. It reads the deposit_tier_*
-- keys from system_settings (the official source), fails closed on a
-- partial or inconsistent set, and -- mirroring the client fallback
-- manifest -- uses the decided values while none of the keys exist yet
-- (docs/TONART-COMMERCIAL-SETTINGS.sql has not been applied).
--
-- A pre-order's deposit is fixed when the admin prices the quote:
-- answer_catalog_quote_request recomputes it from the final total, and
-- submit_catalog_preorder_request now leaves deposit_amount NULL until
-- then (the tier depends on a total that does not exist at intent time).
--
-- Prepared in Git first -- do not apply until release review, the same gate
-- as the Coins validity/FIFO migration. Rollback: restore the previous
-- function bodies from migrations 20261114140837, 20261115230258 and
-- 20261116005500, drop tonecos_preorder_deposit_tiered and restore
-- tonecos_preorder_deposit_fixed, and drop the three helper functions.
BEGIN;

-- Single server-side source of the tier table. The validation mirrors
-- readDepositTiers in src/services/pricing/pricing-settings-service.ts.
CREATE OR REPLACE FUNCTION private_api.tonecos_deposit_tiers()
RETURNS TABLE (
  tier1_max_price numeric,
  tier1_amount numeric,
  tier2_max_price numeric,
  tier2_amount numeric,
  tier3_amount numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_key_count integer;
  v_tier1_max_price numeric(10,2);
  v_tier1_amount numeric(10,2);
  v_tier2_max_price numeric(10,2);
  v_tier2_amount numeric(10,2);
  v_tier3_amount numeric(10,2);
BEGIN
  SELECT count(*)
    INTO v_key_count
    FROM public.system_settings AS setting
   WHERE setting.key IN (
     'deposit_tier_1_max_price',
     'deposit_tier_1_amount',
     'deposit_tier_2_max_price',
     'deposit_tier_2_amount',
     'deposit_tier_3_amount'
   );

  IF v_key_count = 0 THEN
    -- The settings SQL has not been applied yet: use the decided values,
    -- exactly like the client fallback manifest does. Once the keys exist
    -- in system_settings they are the only source.
    RETURN QUERY
      SELECT 500.00::numeric(10,2), 50.00::numeric(10,2),
             1500.00::numeric(10,2), 100.00::numeric(10,2),
             200.00::numeric(10,2);
    RETURN;
  END IF;

  IF v_key_count <> 5 THEN
    RAISE EXCEPTION 'Commercial settings are incomplete: the five deposit tier keys must be configured together'
      USING ERRCODE = '22023';
  END IF;

  SELECT
    MAX(CASE WHEN setting.key = 'deposit_tier_1_max_price'
              AND setting.value ~ '^[0-9]+([.][0-9]{1,2})?$'
             THEN setting.value::numeric(10,2) END),
    MAX(CASE WHEN setting.key = 'deposit_tier_1_amount'
              AND setting.value ~ '^[0-9]+([.][0-9]{1,2})?$'
             THEN setting.value::numeric(10,2) END),
    MAX(CASE WHEN setting.key = 'deposit_tier_2_max_price'
              AND setting.value ~ '^[0-9]+([.][0-9]{1,2})?$'
             THEN setting.value::numeric(10,2) END),
    MAX(CASE WHEN setting.key = 'deposit_tier_2_amount'
              AND setting.value ~ '^[0-9]+([.][0-9]{1,2})?$'
             THEN setting.value::numeric(10,2) END),
    MAX(CASE WHEN setting.key = 'deposit_tier_3_amount'
              AND setting.value ~ '^[0-9]+([.][0-9]{1,2})?$'
             THEN setting.value::numeric(10,2) END)
    INTO v_tier1_max_price, v_tier1_amount, v_tier2_max_price,
         v_tier2_amount, v_tier3_amount
    FROM public.system_settings AS setting
   WHERE setting.key IN (
     'deposit_tier_1_max_price',
     'deposit_tier_1_amount',
     'deposit_tier_2_max_price',
     'deposit_tier_2_amount',
     'deposit_tier_3_amount'
   );

  IF v_tier1_max_price IS NULL OR v_tier1_amount IS NULL
     OR v_tier2_max_price IS NULL OR v_tier2_amount IS NULL
     OR v_tier3_amount IS NULL
     OR v_tier1_max_price <= 0
     OR v_tier1_amount < 0 OR v_tier1_amount > v_tier1_max_price
     OR v_tier2_max_price <= v_tier1_max_price
     OR v_tier2_amount < 0 OR v_tier2_amount > v_tier2_max_price
     OR v_tier3_amount < 0 OR v_tier3_amount > v_tier2_max_price THEN
    RAISE EXCEPTION 'Commercial settings are invalid: deposit tiers are inconsistent'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
    SELECT v_tier1_max_price, v_tier1_amount, v_tier2_max_price,
           v_tier2_amount, v_tier3_amount;
END;
$function$;

REVOKE ALL ON FUNCTION private_api.tonecos_deposit_tiers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.tonecos_deposit_tiers()
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private_api.tonecos_deposit_for_total(p_total numeric)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_tier1_max_price numeric(10,2);
  v_tier1_amount numeric(10,2);
  v_tier2_max_price numeric(10,2);
  v_tier2_amount numeric(10,2);
  v_tier3_amount numeric(10,2);
BEGIN
  IF p_total IS NULL OR p_total <= 0 OR p_total <> round(p_total, 2) THEN
    RAISE EXCEPTION 'Invalid total for the tiered deposit calculation'
      USING ERRCODE = '22023';
  END IF;

  SELECT tiers.tier1_max_price, tiers.tier1_amount, tiers.tier2_max_price,
         tiers.tier2_amount, tiers.tier3_amount
    INTO v_tier1_max_price, v_tier1_amount, v_tier2_max_price,
         v_tier2_amount, v_tier3_amount
    FROM private_api.tonecos_deposit_tiers() AS tiers;

  IF p_total <= v_tier1_max_price THEN
    RETURN v_tier1_amount;
  ELSIF p_total <= v_tier2_max_price THEN
    RETURN v_tier2_amount;
  END IF;
  RETURN v_tier3_amount;
END;
$function$;

REVOKE ALL ON FUNCTION private_api.tonecos_deposit_for_total(numeric)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.tonecos_deposit_for_total(numeric)
  TO authenticated, service_role;

-- Null-safe consistency predicate shared by the quotes constraint and every
-- pre-order payment guard below: a stored deposit is consistent only when
-- it equals the tiered deposit of the stored total.
CREATE OR REPLACE FUNCTION private_api.tonecos_preorder_deposit_is_consistent(
  p_deposit numeric,
  p_total numeric
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF p_deposit IS NULL OR p_total IS NULL OR p_total <= 0 THEN
    RETURN false;
  END IF;
  RETURN p_deposit = private_api.tonecos_deposit_for_total(p_total);
END;
$function$;

REVOKE ALL ON FUNCTION private_api.tonecos_preorder_deposit_is_consistent(numeric,numeric)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.tonecos_preorder_deposit_is_consistent(numeric,numeric)
  TO authenticated, service_role;

-- The fixed-amount constraint becomes a tier-consistency constraint. The
-- deposit stays NULL while the quote is unpriced, so pending intents remain
-- valid; once a total and a deposit coexist they must agree by tier.
ALTER TABLE public.quotes
  DROP CONSTRAINT IF EXISTS tonecos_preorder_deposit_fixed,
  ADD CONSTRAINT tonecos_preorder_deposit_tiered CHECK (
    NOT is_preorder
    OR deposit_amount IS NULL
    OR private_api.tonecos_preorder_deposit_is_consistent(deposit_amount, total_amount)
  ) NOT VALID;

-- A customer can opt into the tiered pre-order flow while creating the same
-- quote record used by the catalog, admin response and customer history.
-- The deposit itself is fixed later, when the admin prices the quote,
-- because the tier depends on the final total.
CREATE OR REPLACE FUNCTION private_api.submit_catalog_preorder_request(
  p_models jsonb,
  p_notes text DEFAULT NULL,
  p_whatsapp text DEFAULT NULL,
  p_postal_code text DEFAULT NULL,
  p_scale text DEFAULT 'a definir',
  p_finishing text DEFAULT 'a definir'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_quote_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  v_quote_id := private_api.submit_catalog_quote_request(
    p_models, p_notes, p_whatsapp, p_postal_code, p_scale, p_finishing
  );

  UPDATE public.quotes
     SET is_preorder = true,
         deposit_amount = NULL,
         remaining_amount = NULL,
         payment_status = 'pending',
         updated_at = clock_timestamp()
   WHERE id = v_quote_id
     AND user_id = v_user_id
     AND COALESCE(is_preorder, false) = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pre-order quote could not be initialized' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_quote_id;
END;
$function$;

REVOKE ALL ON FUNCTION private_api.submit_catalog_preorder_request(jsonb,text,text,text,text,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.submit_catalog_preorder_request(jsonb,text,text,text,text,text)
  TO authenticated, service_role;

COMMENT ON FUNCTION public.submit_catalog_preorder_request(jsonb,text,text,text,text,text) IS
  'Creates a catalog pre-order intent for the current customer; the tiered deposit (R$50/R$100/R$200 by final total) is fixed when the admin prices the quote, and payment is requested only after admin pricing.';

-- Pricing a pre-order now fixes its deposit from the tiered rule applied to
-- the final (post-discount) total, replacing the stored fixed R$50.
CREATE OR REPLACE FUNCTION private_api.answer_catalog_quote_request(
  p_quote_id uuid,
  p_amount numeric,
  p_message text,
  p_discount_percent integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_previous text;
  v_is_preorder boolean;
  v_deposit numeric(10,2);
  v_discount_amount numeric(10,2);
  v_final_amount numeric(10,2);
  v_offer_id uuid;
  v_updated uuid;
  v_message text := NULLIF(btrim(COALESCE(p_message, '')), '');
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_quote_id IS NULL OR p_amount IS NULL OR p_amount <= 0
     OR p_amount > 99999999.99 OR p_amount <> round(p_amount, 2)
     OR p_discount_percent IS NULL OR p_discount_percent NOT BETWEEN 0 AND 50
     OR length(COALESCE(v_message, '')) > 2000 THEN
    RAISE EXCEPTION 'Invalid quote response' USING ERRCODE = '22023';
  END IF;
  v_discount_amount := round(p_amount * p_discount_percent / 100.0, 2);
  v_final_amount := (p_amount - v_discount_amount)::numeric(10,2);
  IF v_final_amount <= 0 THEN
    RAISE EXCEPTION 'Discounted quote total must remain positive' USING ERRCODE = '22023';
  END IF;

  SELECT quote.status, COALESCE(quote.is_preorder, false),
         quote.commercial_offer_id
    INTO v_previous, v_is_preorder, v_offer_id
    FROM public.quotes quote
   WHERE quote.id = p_quote_id AND quote.catalog_requested_at IS NOT NULL
   FOR UPDATE;
  IF v_previous IS NULL OR v_previous NOT IN ('pending', 'reviewing') THEN
    RAISE EXCEPTION 'Quote unavailable for pricing' USING ERRCODE = 'P0002';
  END IF;
  IF v_offer_id IS NOT NULL THEN
    RAISE EXCEPTION 'Use admin_answer_tonart_extra_order for catalog extra orders' USING ERRCODE = '22023';
  END IF;
  IF v_is_preorder THEN
    v_deposit := private_api.tonecos_deposit_for_total(v_final_amount);
    IF v_final_amount <= v_deposit THEN
      RAISE EXCEPTION 'Pre-order total after discount must exceed the tiered deposit' USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.quotes quote
     SET list_amount = p_amount,
         discount_percent = p_discount_percent,
         discount_amount = v_discount_amount,
         total_amount = v_final_amount,
         deposit_amount = CASE WHEN v_is_preorder THEN v_deposit ELSE quote.deposit_amount END,
         remaining_amount = CASE WHEN v_is_preorder THEN v_final_amount - v_deposit ELSE quote.remaining_amount END,
         admin_response = v_message,
         status = 'answered',
         updated_at = clock_timestamp()
   WHERE quote.id = p_quote_id
   RETURNING quote.id INTO v_updated;
  INSERT INTO public.quote_events (
    quote_id, actor_user_id, event_type, from_status, to_status, amount, response_text
  ) VALUES (
    p_quote_id, (SELECT auth.uid()), 'answered', v_previous, 'answered', v_final_amount, v_message
  );
  RETURN v_updated;
END;
$function$;

-- Keep the existing payment-link authority while requiring the stored
-- deposit to match the tiered deposit of the quote total.
CREATE OR REPLACE FUNCTION private_api.admin_send_payment_link(
  p_quote_id uuid,
  p_amount numeric,
  p_payment_type text,
  p_payment_link text DEFAULT NULL,
  p_pix_key text DEFAULT NULL,
  p_instructions text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quote public.quotes%ROWTYPE;
  v_payment_link text := NULLIF(btrim(COALESCE(p_payment_link, '')), '');
  v_pix_key text := NULLIF(btrim(COALESCE(p_pix_key, '')), '');
  v_instructions text := NULLIF(btrim(COALESCE(p_instructions, '')), '');
  v_expected_amount numeric(10,2);
  v_paid_amount numeric(10,2);
  v_link_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_quote_id IS NULL
     OR p_payment_type IS NULL OR p_payment_type NOT IN ('deposit', 'final', 'full')
     OR p_amount IS NULL OR p_amount <= 0 OR p_amount > 99999999.99
     OR p_amount <> round(p_amount, 2)
     OR (v_payment_link IS NOT NULL AND (
       length(v_payment_link) > 2000
       OR v_payment_link !~* '^https://[^[:space:]]+$'
       OR v_payment_link ~* '^https://[^/]*@'
     ))
     OR (v_pix_key IS NOT NULL AND length(v_pix_key) > 220)
     OR v_instructions IS NULL OR length(v_instructions) > 4000
     OR (v_payment_link IS NULL AND v_pix_key IS NULL) THEN
    RAISE EXCEPTION 'Invalid quote payment instructions' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id FOR UPDATE;
  IF NOT FOUND OR v_quote.status <> 'answered' THEN
    RAISE EXCEPTION 'Answered quote is unavailable for payment instructions' USING ERRCODE = 'P0002';
  END IF;

  IF p_payment_type = 'full' THEN
    IF COALESCE(v_quote.is_preorder, false)
       OR COALESCE(v_quote.payment_status, 'pending') <> 'pending'
       OR COALESCE(v_quote.total_amount, 0) <= 0 THEN
      RAISE EXCEPTION 'Full quote payment is not payable' USING ERRCODE = '22023';
    END IF;
    SELECT COALESCE(sum(amount), 0)::numeric(10,2) INTO v_paid_amount
      FROM public.quote_payments
     WHERE quote_id = p_quote_id AND status = 'completed';
    v_expected_amount := round(v_quote.total_amount - v_paid_amount, 2);
    IF v_quote.remaining_amount IS NOT NULL
       AND v_quote.remaining_amount <> v_expected_amount THEN
      RAISE EXCEPTION 'Quote balance is inconsistent' USING ERRCODE = '22023';
    END IF;
    IF v_expected_amount <= 0 THEN
      RAISE EXCEPTION 'Quote is already paid' USING ERRCODE = '22023';
    END IF;
  ELSIF p_payment_type = 'deposit' THEN
    IF NOT COALESCE(v_quote.is_preorder, false)
       OR v_quote.payment_status <> 'pending'
       OR NOT private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
       OR COALESCE(v_quote.total_amount, 0) <= v_quote.deposit_amount THEN
      RAISE EXCEPTION 'Pre-order deposit is not payable' USING ERRCODE = '22023';
    END IF;
    v_expected_amount := v_quote.deposit_amount;
  ELSE
    IF NOT COALESCE(v_quote.is_preorder, false)
       OR v_quote.payment_status <> 'deposit_paid'
       OR NOT COALESCE(v_quote.ready_for_final_payment, false)
       OR NOT private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
       OR COALESCE(v_quote.remaining_amount, 0) <= 0
       OR COALESCE(v_quote.total_amount, 0) <= v_quote.deposit_amount
       OR v_quote.remaining_amount <> v_quote.total_amount - v_quote.deposit_amount THEN
      RAISE EXCEPTION 'Pre-order balance is not payable' USING ERRCODE = '22023';
    END IF;
    v_expected_amount := v_quote.remaining_amount;
  END IF;

  IF p_amount <> v_expected_amount THEN
    RAISE EXCEPTION 'Payment amount does not match the quote balance' USING ERRCODE = '22023';
  END IF;

  UPDATE public.payment_links
     SET status = 'cancelled', updated_at = clock_timestamp()
   WHERE quote_id = p_quote_id AND status = 'sent';
  INSERT INTO public.payment_links (
    quote_id, payment_type, amount, payment_link, pix_key,
    instructions, sent_by, status, updated_at
  ) VALUES (
    p_quote_id, p_payment_type, v_expected_amount, v_payment_link, v_pix_key,
    v_instructions, (SELECT auth.uid()), 'sent', clock_timestamp()
  ) RETURNING id INTO v_link_id;
  UPDATE public.quotes
     SET payment_status = CASE WHEN p_payment_type = 'full' THEN 'pending' ELSE payment_status END,
         remaining_amount = CASE WHEN p_payment_type = 'full' THEN v_expected_amount ELSE remaining_amount END,
         payment_link = v_payment_link,
         pix_key = v_pix_key,
         payment_instructions = v_instructions,
         payment_link_sent_at = clock_timestamp(),
         updated_at = clock_timestamp()
   WHERE id = p_quote_id;
  RETURN v_link_id;
END;
$function$;

-- The customer voucher for the deposit now expects the stored tiered
-- deposit instead of the fixed R$50 literal.
CREATE OR REPLACE FUNCTION private_api.submit_catalog_preorder_voucher_for_current_user(
  p_quote_id uuid,
  p_payment_type text,
  p_payment_voucher_path text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_quote public.quotes%ROWTYPE;
  v_payment_type text := NULLIF(btrim(COALESCE(p_payment_type, '')), '');
  v_expected_amount numeric(10,2);
  v_paid_amount numeric(10,2);
  v_is_preorder boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;
  IF p_quote_id IS NULL OR v_payment_type IS NULL
     OR v_payment_type NOT IN ('deposit', 'final', 'full') THEN
    RAISE EXCEPTION 'Invalid quote payment' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_quote
    FROM public.quotes
   WHERE id = p_quote_id AND user_id = v_user_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quote not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_quote.status <> 'answered' THEN
    RAISE EXCEPTION 'Answered quote is unavailable for payment' USING ERRCODE = '22023';
  END IF;

  v_is_preorder := COALESCE(v_quote.is_preorder, false);
  IF v_is_preorder THEN
    IF v_payment_type = 'deposit' THEN
      IF v_quote.payment_status::text <> 'pending'
         OR NOT private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
         OR COALESCE(v_quote.total_amount, 0) <= v_quote.deposit_amount THEN
        RAISE EXCEPTION 'Pre-order deposit is not available' USING ERRCODE = '22023';
      END IF;
      v_expected_amount := v_quote.deposit_amount;
    ELSIF v_payment_type = 'final' THEN
      IF v_quote.payment_status::text <> 'deposit_paid'
         OR NOT COALESCE(v_quote.ready_for_final_payment, false)
         OR COALESCE(v_quote.remaining_amount, 0) <= 0 THEN
        RAISE EXCEPTION 'Final pre-order payment is not available' USING ERRCODE = '22023';
      END IF;
      v_expected_amount := v_quote.remaining_amount;
    ELSE
      RAISE EXCEPTION 'Pre-order payment must be deposit or final' USING ERRCODE = '22023';
    END IF;
  ELSE
    IF v_payment_type <> 'full'
       OR v_quote.payment_status::text <> 'pending'
       OR COALESCE(v_quote.total_amount, 0) <= 0 THEN
      RAISE EXCEPTION 'Full quote payment is not available' USING ERRCODE = '22023';
    END IF;

    SELECT COALESCE(sum(payment.amount), 0)::numeric(10,2)
      INTO v_paid_amount
      FROM public.quote_payments AS payment
     WHERE payment.quote_id = p_quote_id
       AND payment.status = 'completed';

    IF v_paid_amount < 0 OR v_paid_amount >= v_quote.total_amount THEN
      RAISE EXCEPTION 'Quote balance is not payable' USING ERRCODE = '22023';
    END IF;
    v_expected_amount := round(v_quote.total_amount - v_paid_amount, 2);
    IF v_quote.remaining_amount IS NOT NULL
       AND v_quote.remaining_amount <> v_expected_amount THEN
      RAISE EXCEPTION 'Quote balance is inconsistent' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_quote.payment_link_sent_at IS NULL
     OR (v_payment_type = 'final' AND (
         v_quote.final_payment_notified_at IS NULL
         OR v_quote.payment_link_sent_at < v_quote.final_payment_notified_at
       ))
     OR (v_quote.payment_link IS NULL AND v_quote.pix_key IS NULL) THEN
    RAISE EXCEPTION 'Payment instructions are not available' USING ERRCODE = '22023';
  END IF;

  IF p_payment_voucher_path IS NULL OR length(p_payment_voucher_path) > 512
     OR p_payment_voucher_path !~ (
       '^quotes/' || v_user_id::text || '/' || p_quote_id::text ||
       '/[0-9]{10,16}-[0-9a-f]{16}\.(jpg|jpeg|png|pdf)$'
     ) THEN
    RAISE EXCEPTION 'Invalid payment voucher path' USING ERRCODE = '22023';
  END IF;

  UPDATE public.quotes
     SET payment_status = 'under_review',
         payment_voucher_path = p_payment_voucher_path,
         payment_voucher_type = v_payment_type,
         payment_voucher_rejection_reason = NULL,
         payment_voucher_reviewed_at = NULL,
         payment_voucher_reviewed_by = NULL,
         updated_at = clock_timestamp()
   WHERE id = p_quote_id;

  RETURN jsonb_build_object(
    'quote_id', p_quote_id,
    'payment_type', v_payment_type,
    'amount', v_expected_amount,
    'payment_status', 'under_review'
  );
END;
$function$;

REVOKE ALL ON FUNCTION private_api.submit_catalog_preorder_voucher_for_current_user(uuid,text,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private_api.submit_catalog_preorder_voucher_for_current_user(uuid,text,text)
  TO authenticated, service_role;

COMMENT ON FUNCTION public.submit_catalog_preorder_voucher_for_current_user(uuid,text,text) IS
  'Queues a customer voucher for the tiered preorder deposit or the remaining cash balance of an answered quote; it never confirms payment.';

-- Final payment may be released only for a priced, paid deposit with a
-- consistent tiered split; final PIX instructions are sent after this
-- state transition.
CREATE OR REPLACE FUNCTION public.admin_release_preorder_final_payment(p_quote_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quote public.quotes%ROWTYPE;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_quote FROM public.quotes
   WHERE id = p_quote_id AND COALESCE(is_preorder, false) = true FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Preorder quote not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_quote.status <> 'answered'
     OR v_quote.payment_status::text <> 'deposit_paid'
     OR COALESCE(v_quote.ready_for_final_payment, false)
     OR NOT private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
     OR COALESCE(v_quote.total_amount, 0) <= v_quote.deposit_amount
     OR COALESCE(v_quote.remaining_amount, 0) <> v_quote.total_amount - v_quote.deposit_amount THEN
    RAISE EXCEPTION 'Preorder is not ready for final payment release' USING ERRCODE = '22023';
  END IF;
  UPDATE public.quotes
     SET ready_for_final_payment = true,
         final_payment_notified_at = now(),
         updated_at = now()
   WHERE id = p_quote_id;
  RETURN p_quote_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_release_preorder_final_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_release_preorder_final_payment(uuid) TO authenticated, service_role;

-- Registering a verified deposit or final payment now requires the stored
-- deposit to match the tiered deposit of the quote total.
CREATE OR REPLACE FUNCTION private_api.admin_register_preorder_manual_payment(
  p_quote_id uuid,
  p_payment_type text,
  p_amount numeric
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quote public.quotes%ROWTYPE;
  v_payment_type text := NULLIF(btrim(COALESCE(p_payment_type, '')), '');
  v_amount numeric(10,2) := round(COALESCE(p_amount, 0), 2);
  v_expected numeric(10,2);
  v_paid numeric(10,2);
  v_payment_id uuid;
  v_is_voucher_review boolean;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT (SELECT private_api.is_current_admin()) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF v_payment_type IS NULL OR v_payment_type NOT IN ('deposit', 'final', 'full') THEN
    RAISE EXCEPTION 'Invalid quote payment type' USING ERRCODE = '22023';
  END IF;
  IF p_quote_id IS NULL OR p_amount IS NULL OR p_amount <> v_amount
     OR v_amount <= 0 OR v_amount > 99999999.99 THEN
    RAISE EXCEPTION 'Invalid payment amount' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id FOR UPDATE;
  IF NOT FOUND OR v_quote.status <> 'answered' THEN
    RAISE EXCEPTION 'Answered quote not found' USING ERRCODE = 'P0002';
  END IF;
  v_is_voucher_review := v_quote.payment_status::text = 'under_review';

  IF v_payment_type = 'full' THEN
    IF COALESCE(v_quote.is_preorder, false)
       OR COALESCE(v_quote.payment_status::text, 'pending') NOT IN ('pending', 'under_review')
       OR COALESCE(v_quote.total_amount, 0) <= 0 THEN
      RAISE EXCEPTION 'Full quote payment is not available' USING ERRCODE = '22023';
    END IF;
    SELECT COALESCE(sum(amount), 0)::numeric(10,2) INTO v_paid
      FROM public.quote_payments WHERE quote_id = p_quote_id AND status = 'completed';
    v_expected := round(v_quote.total_amount - v_paid, 2);
    IF v_quote.remaining_amount IS NOT NULL
       AND v_quote.remaining_amount <> v_expected THEN
      RAISE EXCEPTION 'Quote balance is inconsistent' USING ERRCODE = '22023';
    END IF;
  ELSIF v_payment_type = 'deposit' THEN
    IF NOT COALESCE(v_quote.is_preorder, false)
       OR COALESCE(v_quote.payment_status::text, '') NOT IN ('pending', 'under_review')
       OR NOT private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
       OR COALESCE(v_quote.total_amount, 0) <= v_quote.deposit_amount THEN
      RAISE EXCEPTION 'Deposit can only be registered for pending preorders' USING ERRCODE = '22023';
    END IF;
    v_expected := v_quote.deposit_amount;
  ELSE
    IF NOT COALESCE(v_quote.is_preorder, false)
       OR COALESCE(v_quote.payment_status::text, '') NOT IN ('deposit_paid', 'under_review')
       OR NOT COALESCE(v_quote.ready_for_final_payment, false)
       OR NOT private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
       OR COALESCE(v_quote.total_amount, 0) <= v_quote.deposit_amount
       OR COALESCE(v_quote.remaining_amount, 0) <> v_quote.total_amount - v_quote.deposit_amount THEN
      RAISE EXCEPTION 'Final payment can only be registered after release' USING ERRCODE = '22023';
    END IF;
    v_expected := v_quote.remaining_amount;
  END IF;

  IF v_is_voucher_review AND (
       v_quote.payment_voucher_path IS NULL
       OR v_quote.payment_voucher_type IS DISTINCT FROM v_payment_type
     ) THEN
    RAISE EXCEPTION 'Voucher does not match the pending payment' USING ERRCODE = '22023';
  END IF;
  IF v_amount <> v_expected THEN
    RAISE EXCEPTION 'Payment amount must match the configured quote amount' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.quote_payments (
    quote_id, user_id, payment_type, amount, status, payment_method,
    paid_at, recorded_by, payment_voucher_path, updated_at
  ) VALUES (
    p_quote_id, v_quote.user_id, v_payment_type, v_expected, 'completed',
    CASE WHEN v_is_voucher_review THEN 'voucher' ELSE 'manual' END,
    now(), auth.uid(),
    CASE WHEN v_is_voucher_review THEN v_quote.payment_voucher_path ELSE NULL END, now()
  ) RETURNING id INTO v_payment_id;

  UPDATE public.payment_links
     SET status = 'cancelled', updated_at = clock_timestamp()
   WHERE quote_id = p_quote_id AND payment_type = v_payment_type AND status = 'sent';
  UPDATE public.quotes
     SET payment_status = CASE WHEN v_payment_type = 'deposit' THEN 'deposit_paid' ELSE 'fully_paid' END,
         remaining_amount = CASE WHEN v_payment_type = 'full' THEN NULL ELSE remaining_amount END,
         ready_for_final_payment = CASE WHEN v_payment_type IN ('final', 'full') THEN false ELSE ready_for_final_payment END,
         payment_voucher_rejection_reason = NULL,
         payment_voucher_reviewed_at = now(),
         payment_voucher_reviewed_by = auth.uid(),
         updated_at = now()
   WHERE id = p_quote_id;
  RETURN v_payment_id;
END;
$function$;

NOTIFY pgrst, 'reload schema';
COMMIT;
