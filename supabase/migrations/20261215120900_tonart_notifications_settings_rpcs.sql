-- Notification center port (owner-approved 2026-12-15): the admin
-- notification settings RPCs (admin_get_or_create_notification_settings,
-- admin_update_notification_settings). Retired form (20260525049000):
-- SECURITY DEFINER, admin asserted, key allowlist on update. Adapted:
-- the retired assert_admin_access() becomes
-- private_api.is_current_admin(), and updated_at is maintained inside
-- the update RPC because the retired handle_updated_at() trigger helper
-- is not part of this lineage (design item C4). EXECUTE is
-- service_role-only: the admin UI reaches these through the admin-rpc
-- gateway, which asserts admin before dispatching.

create or replace function public.admin_get_or_create_notification_settings()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_user_id uuid := (select auth.uid());
  v_row public.admin_notification_settings%rowtype;
begin
  if v_user_id is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  select *
    into v_row
    from public.admin_notification_settings
   where user_id = v_user_id;

  if v_row.user_id is null then
    insert into public.admin_notification_settings (user_id)
    values (v_user_id)
    returning * into v_row;
  end if;

  return to_jsonb(v_row);
end;
$fn$;
revoke all on function public.admin_get_or_create_notification_settings()
  from public, anon, authenticated;
grant execute on function public.admin_get_or_create_notification_settings()
  to service_role;

create or replace function public.admin_update_notification_settings(p_updates jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_user_id uuid := (select auth.uid());
  v_key text;
  v_value text;
  v_allowed boolean;
  v_row public.admin_notification_settings%rowtype;
begin
  if v_user_id is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_updates is null or jsonb_typeof(p_updates) <> 'object' then
    raise exception 'Notification settings payload must be an object' using errcode = '22023';
  end if;

  for v_key, v_value in select key, value from jsonb_each_text(p_updates)
  loop
    v_allowed := v_key in (
      'new_quote_enabled',
      'payment_received_enabled',
      'support_ticket_enabled',
      'subscription_canceled_enabled',
      'low_stock_enabled',
      'system_error_enabled',
      'new_user_enabled',
      'preorder_completed_enabled',
      'production_ready_enabled',
      'message_received_enabled',
      'sound_enabled',
      'email_enabled',
      'push_enabled'
    );

    if v_allowed and v_value not in ('true', 'false') then
      raise exception 'Invalid boolean setting' using errcode = '22023';
    end if;

    if not v_allowed and v_key = 'sound_volume' then
      if v_value !~ '^[0-9]+(\.[0-9]+)?$' or v_value::numeric < 0 or v_value::numeric > 1 then
        raise exception 'Invalid sound volume' using errcode = '22023';
      end if;
      v_allowed := true;
    end if;

    if not v_allowed and v_key = 'email_frequency' then
      if v_value not in ('instant', 'daily', 'weekly', 'never') then
        raise exception 'Invalid email frequency' using errcode = '22023';
      end if;
      v_allowed := true;
    end if;

    if not v_allowed then
      raise exception 'Unsupported notification setting: %', v_key using errcode = '22023';
    end if;
  end loop;

  insert into public.admin_notification_settings (user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  update public.admin_notification_settings
  set
    new_quote_enabled = coalesce((p_updates->>'new_quote_enabled')::boolean, new_quote_enabled),
    payment_received_enabled = coalesce((p_updates->>'payment_received_enabled')::boolean, payment_received_enabled),
    support_ticket_enabled = coalesce((p_updates->>'support_ticket_enabled')::boolean, support_ticket_enabled),
    subscription_canceled_enabled = coalesce((p_updates->>'subscription_canceled_enabled')::boolean, subscription_canceled_enabled),
    low_stock_enabled = coalesce((p_updates->>'low_stock_enabled')::boolean, low_stock_enabled),
    system_error_enabled = coalesce((p_updates->>'system_error_enabled')::boolean, system_error_enabled),
    new_user_enabled = coalesce((p_updates->>'new_user_enabled')::boolean, new_user_enabled),
    preorder_completed_enabled = coalesce((p_updates->>'preorder_completed_enabled')::boolean, preorder_completed_enabled),
    production_ready_enabled = coalesce((p_updates->>'production_ready_enabled')::boolean, production_ready_enabled),
    message_received_enabled = coalesce((p_updates->>'message_received_enabled')::boolean, message_received_enabled),
    sound_enabled = coalesce((p_updates->>'sound_enabled')::boolean, sound_enabled),
    email_enabled = coalesce((p_updates->>'email_enabled')::boolean, email_enabled),
    push_enabled = coalesce((p_updates->>'push_enabled')::boolean, push_enabled),
    sound_volume = coalesce((p_updates->>'sound_volume')::numeric, sound_volume),
    email_frequency = coalesce(p_updates->>'email_frequency', email_frequency),
    updated_at = now()
  where user_id = v_user_id
  returning * into v_row;

  return to_jsonb(v_row);
end;
$fn$;
revoke all on function public.admin_update_notification_settings(jsonb)
  from public, anon, authenticated;
grant execute on function public.admin_update_notification_settings(jsonb)
  to service_role;

comment on function public.admin_get_or_create_notification_settings() is
  'Admin-only notification settings fetch/create for the current admin.';
comment on function public.admin_update_notification_settings(jsonb) is
  'Admin-only validated notification settings update for the current admin.';
notify pgrst, 'reload schema';
