-- Edge correction B (stage-4 arbitration, 2026-12-15): port of the
-- delivery status RPCs that the live update-delivery-status and
-- bulk-update-delivery-status Edge Functions call as their central
-- operation. admin_update_subscription_delivery_status only ever existed
-- in the retired generation (20260525056000, grants moved behind
-- service_role in 20260615124432) and answers PGRST202 today, so every
-- delivery status update through those Edges fails.
-- Kept from the retired final form: the transition table (identical to
-- the _shared/delivery-status.ts forward/reverse maps the Edges
-- validate with), every validation and error code the Edges branch on
-- (DELIVERY_NOT_FOUND, INVALID_STATUS_TRANSITION, INVALID_TRACKING_CODE,
-- INVALID_NOTES), the timestamp side effects and the return contract
-- { delivery, previousStatus, newStatus, trackingCodeAdded,
-- trackingCodeChanged } that the Edge parses field by field. All target
-- statuses exist in the live public.purchase_status enum and all touched
-- columns exist on the live subscription_deliveries table.
-- Adapted to this lineage:
--   * public.assert_admin_access() does not exist here. Authorization is
--     dual-path, matching how the Edges actually call: service_role with
--     an explicit p_admin_user_id that must be a member of
--     private_api.admin_users (the Edges assert the admin JWT before
--     calling), or an authenticated caller that is a current admin.
--   * The retired public.admin_action_logs table does not exist here.
--     The audit row goes to the November lineage's canonical
--     public.payment_verification_audit_logs with
--     order_type = 'subscription_delivery'.
--   * shipping/delivered/actual-delivery/reveal columns are date typed
--     in this lineage, so the timestamps are assigned as dates.
begin;

create or replace function public.admin_is_valid_subscription_delivery_transition(
  p_current_status text,
  p_new_status text,
  p_allow_same_status boolean default false,
  p_allow_reverse boolean default true
)
returns boolean
language plpgsql
stable
set search_path = ''
as $fn$
declare
  v_current text := nullif(btrim(coalesce(p_current_status, '')), '');
  v_new text := nullif(btrim(coalesce(p_new_status, '')), '');
begin
  if p_allow_same_status and v_current = v_new then
    return true;
  end if;

  if v_current is null or v_new is null then
    return false;
  end if;

  if (v_current = 'pending' and v_new in ('scheduled', 'pending_choice', 'confirmed', 'cancelled'))
    or (v_current = 'scheduled' and v_new in ('pending_choice', 'confirmed', 'cancelled'))
    or (v_current = 'pending_choice' and v_new in ('confirmed', 'cancelled'))
    or (v_current = 'confirmed' and v_new in ('in_production', 'cancelled'))
    or (v_current = 'in_production' and v_new in ('shipped', 'cancelled'))
    or (v_current = 'shipped' and v_new = 'delivered')
    or (v_current = 'delivered' and v_new = 'revealed') then
    return true;
  end if;

  if coalesce(p_allow_reverse, true) and (
    (v_current = 'pending_choice' and v_new in ('scheduled', 'pending'))
    or (v_current = 'confirmed' and v_new in ('pending_choice', 'scheduled', 'pending'))
    or (v_current = 'in_production' and v_new = 'confirmed')
    or (v_current = 'shipped' and v_new = 'in_production')
    or (v_current = 'delivered' and v_new = 'shipped')
    or (v_current = 'revealed' and v_new = 'delivered')
  ) then
    return true;
  end if;

  return false;
end;
$fn$;

create or replace function public.admin_update_subscription_delivery_status(
  p_delivery_id uuid,
  p_status text,
  p_tracking_code text default null,
  p_notes text default null,
  p_action_type text default 'status_update',
  p_allow_same_status boolean default false,
  p_admin_user_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_delivery public.subscription_deliveries%rowtype;
  v_updated public.subscription_deliveries%rowtype;
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_tracking_code text := nullif(upper(btrim(coalesce(p_tracking_code, ''))), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_action_type text := coalesce(nullif(btrim(p_action_type), ''), 'status_update');
  v_previous_status text;
  v_previous_tracking_code text;
  v_now timestamptz := now();
  v_admin_user_id uuid;
begin
  if coalesce((select auth.role()), '') = 'service_role' then
    if p_admin_user_id is null then
      raise exception 'ADMIN_USER_ID_REQUIRED' using errcode = '22023';
    end if;
    if not exists (
      select 1 from private_api.admin_users where user_id = p_admin_user_id
    ) then
      raise exception 'Admin access required' using errcode = '42501';
    end if;
    v_admin_user_id := p_admin_user_id;
  else
    if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
      raise exception 'Admin access required' using errcode = '42501';
    end if;
    v_admin_user_id := (select auth.uid());
  end if;

  if p_delivery_id is null then
    raise exception 'DELIVERY_ID_REQUIRED' using errcode = '22023';
  end if;

  if v_status not in (
    'scheduled',
    'pending_choice',
    'confirmed',
    'in_production',
    'shipped',
    'delivered',
    'revealed',
    'cancelled'
  ) then
    raise exception 'INVALID_DELIVERY_STATUS:%', coalesce(v_status, '') using errcode = '22023';
  end if;

  if v_tracking_code is not null
     and (length(v_tracking_code) < 6
       or length(v_tracking_code) > 32
       or v_tracking_code !~ '^[A-Z0-9][A-Z0-9 -]{5,31}$') then
    raise exception 'INVALID_TRACKING_CODE' using errcode = '22023';
  end if;

  if v_notes is not null and (length(v_notes) > 1000 or v_notes ~ '<[^>]*>') then
    raise exception 'INVALID_NOTES' using errcode = '22023';
  end if;

  select *
    into v_delivery
    from public.subscription_deliveries
   where id = p_delivery_id
   for update;

  if not found then
    raise exception 'DELIVERY_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_previous_status := v_delivery.status::text;
  v_previous_tracking_code := v_delivery.tracking_code;

  if not public.admin_is_valid_subscription_delivery_transition(
    v_previous_status,
    v_status,
    coalesce(p_allow_same_status, false)
      and v_tracking_code is not null
      and v_tracking_code is distinct from v_previous_tracking_code,
    true
  ) then
    raise exception 'INVALID_STATUS_TRANSITION:%:%', v_previous_status, v_status using errcode = '22023';
  end if;

  update public.subscription_deliveries
     set status = v_status::public.purchase_status,
         tracking_code = coalesce(v_tracking_code, tracking_code),
         shipping_date = case
           when v_status = 'shipped' then coalesce(shipping_date, v_now::date)
           else shipping_date
         end,
         delivered_date = case
           when v_status = 'delivered' then coalesce(delivered_date, v_now::date)
           else delivered_date
         end,
         actual_delivery_date = case
           when v_status = 'delivered' then coalesce(actual_delivery_date, v_now::date)
           else actual_delivery_date
         end,
         reveal_date = case
           when v_status = 'revealed' then coalesce(reveal_date, v_now::date)
           else reveal_date
         end,
         updated_at = v_now
   where id = p_delivery_id
   returning * into v_updated;

  insert into public.payment_verification_audit_logs (
    order_id,
    order_type,
    admin_user_id,
    action_type,
    previous_status,
    new_status,
    notes,
    created_at
  )
  values (
    p_delivery_id,
    'subscription_delivery',
    v_admin_user_id,
    v_action_type,
    v_previous_status,
    v_status,
    v_notes,
    v_now
  );

  return jsonb_build_object(
    'delivery', to_jsonb(v_updated),
    'previousStatus', v_previous_status,
    'newStatus', v_status,
    'trackingCodeAdded',
      v_previous_tracking_code is null
      and v_updated.tracking_code is not null,
    'trackingCodeChanged',
      v_updated.tracking_code is distinct from v_previous_tracking_code
  );
end;
$fn$;

revoke all on function public.admin_is_valid_subscription_delivery_transition(text, text, boolean, boolean)
  from public, anon;
revoke all on function public.admin_update_subscription_delivery_status(uuid, text, text, text, text, boolean, uuid)
  from public, anon;

grant execute on function public.admin_is_valid_subscription_delivery_transition(text, text, boolean, boolean)
  to authenticated, service_role;
grant execute on function public.admin_update_subscription_delivery_status(uuid, text, text, text, text, boolean, uuid)
  to authenticated, service_role;

comment on function public.admin_update_subscription_delivery_status(uuid, text, text, text, text, boolean, uuid) is
  'Admin-only subscription delivery status update with validation, timestamps, tracking code support, and audit log in payment_verification_audit_logs.';

notify pgrst, 'reload schema';
commit;
