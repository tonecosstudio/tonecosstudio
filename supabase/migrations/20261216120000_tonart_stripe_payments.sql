-- Stripe payments for catalog quotes (owner decision, 2026-12-16): the
-- hosted Checkout flow for the tiered pre-order deposit, the final balance
-- and full quote payment. Prepared in Git first -- do not apply until the
-- owner connects the Stripe account and the release review approves it,
-- the same gate as the tiered-deposit migration.
--
-- What this migration adds, and nothing else:
--   * public.stripe_checkout_sessions -- one control row per Checkout
--     session the create-checkout Edge Function opens. Reconciliation
--     surface only; the quote itself remains the commercial authority.
--   * public.stripe_webhook_events -- one row per webhook event id, the
--     first idempotency layer (Stripe retries deliveries; the event id
--     can only ever be processed once).
--   * quote_payments.stripe_payment_intent_id + a partial unique index --
--     the second idempotency layer: a Stripe PaymentIntent can become at
--     most one completed quote payment.
--   * public.register_stripe_quote_payment(...) -- the ONLY writer of
--     Stripe-confirmed payments. It mirrors the eligibility rules and the
--     status transitions of private_api.admin_register_preorder_manual_
--     payment (migration 20261214143000), replacing the admin authority
--     with the webhook signature verified in the Edge Function, and is
--     executable by service_role only.
--
-- Amounts are always derived from the quote inside the database. The
-- webhook passes what Stripe collected; this function re-derives what the
-- quote expected and refuses any divergence, exactly like the manual
-- registration does.
begin;

create table public.stripe_checkout_sessions (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  payment_type text not null check (payment_type in ('deposit', 'final', 'full')),
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null default 'brl' check (currency = 'brl'),
  stripe_session_id text not null unique,
  stripe_payment_intent_id text,
  status text not null default 'open'
    check (status in ('open', 'paid', 'expired', 'failed', 'superseded')),
  checkout_url text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_stripe_checkout_sessions_quote
  on public.stripe_checkout_sessions (quote_id, payment_type, status);
create index idx_stripe_checkout_sessions_payment_intent
  on public.stripe_checkout_sessions (stripe_payment_intent_id)
  where stripe_payment_intent_id is not null;

alter table public.stripe_checkout_sessions enable row level security;
alter table public.stripe_checkout_sessions force row level security;

create policy stripe_checkout_sessions_select_own_or_admin
  on public.stripe_checkout_sessions
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private_api.is_current_admin())
  );

create policy stripe_checkout_sessions_service_role_all
  on public.stripe_checkout_sessions
  for all to service_role
  using (true) with check (true);

revoke all on table public.stripe_checkout_sessions
  from public, anon, authenticated, service_role;
grant select on table public.stripe_checkout_sessions to authenticated;
grant select, insert, update, delete on table public.stripe_checkout_sessions
  to service_role;

comment on table public.stripe_checkout_sessions is
  'Control rows for Stripe Checkout sessions opened for catalog quotes. Written only by the stripe-create-checkout / stripe-webhook Edge Functions (service_role); the quote row stays the commercial authority.';

create table public.stripe_webhook_events (
  id uuid primary key default gen_random_uuid(),
  stripe_event_id text not null unique,
  event_type text not null,
  stripe_session_id text,
  stripe_payment_intent_id text,
  processing_status text not null default 'received'
    check (processing_status in ('received', 'processed', 'duplicate', 'rejected', 'recorded')),
  processing_note text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

alter table public.stripe_webhook_events enable row level security;
alter table public.stripe_webhook_events force row level security;

create policy stripe_webhook_events_service_role_all
  on public.stripe_webhook_events
  for all to service_role
  using (true) with check (true);

revoke all on table public.stripe_webhook_events
  from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.stripe_webhook_events
  to service_role;

comment on table public.stripe_webhook_events is
  'One row per Stripe webhook event id (idempotency + reconciliation). Ids and processing outcome only -- the raw event payload is never stored, so no customer PII lands here.';

alter table public.quote_payments
  add column stripe_payment_intent_id text;

create unique index idx_quote_payments_stripe_payment_intent_unique
  on public.quote_payments (stripe_payment_intent_id)
  where stripe_payment_intent_id is not null;

comment on column public.quote_payments.stripe_payment_intent_id is
  'Set only for Stripe-confirmed payments (payment_method stripe_pix / stripe_card). Unique where present: one PaymentIntent becomes at most one quote payment.';

-- The single writer of Stripe-confirmed quote payments. Mirrors
-- private_api.admin_register_preorder_manual_payment (20261214143000) rule
-- for rule; the differences are the channel's, and only those:
--   * authority is the service_role caller (the webhook Edge Function,
--     which verified the Stripe signature) instead of an admin session;
--   * recorded_by is NULL (system), payment_method is stripe_pix/stripe_card;
--   * no voucher branch (Stripe confirmation replaces voucher review);
--   * idempotent per PaymentIntent: a retry returns the existing payment.
create or replace function public.register_stripe_quote_payment(
  p_quote_id uuid,
  p_payment_type text,
  p_amount_cents bigint,
  p_payment_method text,
  p_stripe_payment_intent_id text,
  p_stripe_event_id text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_quote public.quotes%rowtype;
  v_payment_type text := nullif(btrim(coalesce(p_payment_type, '')), '');
  v_amount numeric(10,2);
  v_expected numeric(10,2);
  v_paid numeric(10,2);
  v_payment_id uuid;
begin
  if v_payment_type is null or v_payment_type not in ('deposit', 'final', 'full') then
    raise exception 'Invalid quote payment type' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('stripe_pix', 'stripe_card') then
    raise exception 'Invalid Stripe payment method' using errcode = '22023';
  end if;
  if p_quote_id is null
     or p_amount_cents is null or p_amount_cents <= 0
     or p_stripe_payment_intent_id is null
     or length(btrim(p_stripe_payment_intent_id)) = 0 then
    raise exception 'Invalid Stripe payment registration' using errcode = '22023';
  end if;
  v_amount := (p_amount_cents::numeric / 100)::numeric(10,2);

  -- Idempotency: a PaymentIntent that already produced a completed quote
  -- payment returns that payment, whatever the retry claims.
  select id into v_payment_id
    from public.quote_payments
   where stripe_payment_intent_id = p_stripe_payment_intent_id
     and status = 'completed';
  if v_payment_id is not null then
    return v_payment_id;
  end if;

  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found or v_quote.status <> 'answered' then
    raise exception 'Answered quote not found' using errcode = 'P0002';
  end if;

  if v_payment_type = 'full' then
    if coalesce(v_quote.is_preorder, false)
       or coalesce(v_quote.payment_status::text, 'pending') <> 'pending'
       or coalesce(v_quote.total_amount, 0) <= 0 then
      raise exception 'Full quote payment is not available' using errcode = '22023';
    end if;
    select coalesce(sum(amount), 0)::numeric(10,2) into v_paid
      from public.quote_payments where quote_id = p_quote_id and status = 'completed';
    v_expected := round(v_quote.total_amount - v_paid, 2);
    if v_quote.remaining_amount is not null
       and v_quote.remaining_amount <> v_expected then
      raise exception 'Quote balance is inconsistent' using errcode = '22023';
    end if;
  elsif v_payment_type = 'deposit' then
    if not coalesce(v_quote.is_preorder, false)
       or coalesce(v_quote.payment_status::text, '') <> 'pending'
       or not private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
       or coalesce(v_quote.total_amount, 0) <= v_quote.deposit_amount then
      raise exception 'Deposit can only be registered for pending preorders' using errcode = '22023';
    end if;
    v_expected := v_quote.deposit_amount;
  else
    if not coalesce(v_quote.is_preorder, false)
       or coalesce(v_quote.payment_status::text, '') <> 'deposit_paid'
       or not coalesce(v_quote.ready_for_final_payment, false)
       or not private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
       or coalesce(v_quote.total_amount, 0) <= v_quote.deposit_amount
       or coalesce(v_quote.remaining_amount, 0) <> v_quote.total_amount - v_quote.deposit_amount then
      raise exception 'Final payment can only be registered after release' using errcode = '22023';
    end if;
    v_expected := v_quote.remaining_amount;
  end if;

  if v_amount <> v_expected then
    raise exception 'Payment amount must match the configured quote amount'
      using errcode = '22023';
  end if;

  insert into public.quote_payments (
    quote_id, user_id, payment_type, amount, status, payment_method,
    paid_at, recorded_by, payment_voucher_path, stripe_payment_intent_id, updated_at
  ) values (
    p_quote_id, v_quote.user_id, v_payment_type, v_expected, 'completed',
    p_payment_method, now(), null, null, p_stripe_payment_intent_id, now()
  ) returning id into v_payment_id;

  update public.payment_links
     set status = 'cancelled', updated_at = clock_timestamp()
   where quote_id = p_quote_id and payment_type = v_payment_type and status = 'sent';
  update public.quotes
     set payment_status = case when v_payment_type = 'deposit' then 'deposit_paid' else 'fully_paid' end,
         remaining_amount = case when v_payment_type = 'full' then null else remaining_amount end,
         ready_for_final_payment = case when v_payment_type in ('final', 'full') then false else ready_for_final_payment end,
         updated_at = now()
   where id = p_quote_id;
  return v_payment_id;
end;
$function$;

revoke all on function public.register_stripe_quote_payment(uuid, text, bigint, text, text, text)
  from public, anon, authenticated;
grant execute on function public.register_stripe_quote_payment(uuid, text, bigint, text, text, text)
  to service_role;

comment on function public.register_stripe_quote_payment(uuid, text, bigint, text, text, text) is
  'Registers a Stripe-confirmed quote payment (webhook, service_role only). Mirrors admin_register_preorder_manual_payment eligibility and transitions; idempotent per PaymentIntent.';

notify pgrst, 'reload schema';
commit;
