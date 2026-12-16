-- Notification center port (owner-approved 2026-12-15): the two
-- remaining server RPCs.
-- should_send_notification (retired 20260528121000) reads the LIVE
-- preference subsystem (public.profiles.notification_preferences); its
-- authorization is adapted from the retired has_role() checks to this
-- lineage: the target user themself, service_role, or a current admin
-- (private_api.is_current_admin()).
-- record_email_notification_event (retired 20260525088000) is the
-- service-role writer for the email_notifications log; the retired
-- customer_mutation_validate_text() helper is not part of this lineage,
-- so its validation (required/trimmed/length-capped text) is inlined
-- with the same limits (design item C4).

create or replace function public.should_send_notification(
  user_id uuid,
  notification_type text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_preferences jsonb;
  v_preference_key text;
begin
  if user_id is null then
    raise exception 'user_id is required' using errcode = '22023';
  end if;

  if (select auth.uid()) is distinct from user_id
     and coalesce((select auth.role()), '') <> 'service_role'
     and not (select private_api.is_current_admin()) then
    raise exception 'Not authorized to inspect notification preferences' using errcode = '42501';
  end if;

  v_preference_key := case notification_type
    when 'stage_update' then 'production_stage_updates'
    when 'item_shipped' then 'item_shipped'
    when 'item_delivered' then 'item_delivered'
    when 'marketing' then 'marketing_emails'
    else null
  end;

  if v_preference_key is null then
    return true;
  end if;

  select coalesce(
           notification_preferences,
           jsonb_build_object(
             'production_stage_updates', true,
             'item_shipped', true,
             'item_delivered', true,
             'marketing_emails', true
           )
         )
    into v_preferences
    from public.profiles
   where id = user_id;

  if v_preferences is null then
    return true;
  end if;

  return coalesce((v_preferences->>v_preference_key)::boolean, true);
end;
$fn$;
revoke all on function public.should_send_notification(uuid, text)
  from public, anon;
grant execute on function public.should_send_notification(uuid, text)
  to authenticated, service_role;

create or replace function public.record_email_notification_event(
  p_conversation_id uuid,
  p_message_id uuid,
  p_recipient_user_id uuid,
  p_status text,
  p_sent_at timestamptz default null,
  p_error_message text default null,
  p_retry_count integer default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_error_message text := nullif(btrim(coalesce(p_error_message, '')), '');
  v_retry_count integer := coalesce(p_retry_count, 0);
  v_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Service role is required' using errcode = '42501';
  end if;

  if p_recipient_user_id is null then
    raise exception 'recipient_user_id is required' using errcode = '22023';
  end if;

  if v_status is null or char_length(v_status) > 40 then
    raise exception 'Invalid email notification status' using errcode = '22023';
  end if;

  if v_error_message is not null and char_length(v_error_message) > 1000 then
    raise exception 'Invalid email notification error_message' using errcode = '22023';
  end if;

  if v_status not in ('pending', 'sent', 'failed', 'skipped') then
    raise exception 'Invalid email notification status' using errcode = '22023';
  end if;

  if v_retry_count < 0 or v_retry_count > 20 then
    raise exception 'retry_count is invalid' using errcode = '22023';
  end if;

  insert into public.email_notifications (
    conversation_id,
    message_id,
    recipient_user_id,
    status,
    sent_at,
    error_message,
    retry_count
  ) values (
    p_conversation_id,
    p_message_id,
    p_recipient_user_id,
    v_status,
    p_sent_at,
    v_error_message,
    v_retry_count
  )
  returning id into v_id;

  return v_id;
end;
$fn$;
revoke all on function public.record_email_notification_event(uuid, uuid, uuid, text, timestamptz, text, integer)
  from public, anon, authenticated;
grant execute on function public.record_email_notification_event(uuid, uuid, uuid, text, timestamptz, text, integer)
  to service_role;

comment on function public.should_send_notification(uuid, text) is
  'Authoritative server-side opt-out check for non-critical customer notifications.';
comment on function public.record_email_notification_event(uuid, uuid, uuid, text, timestamptz, text, integer) is
  'Service-role only validated email notification event insert.';
notify pgrst, 'reload schema';
