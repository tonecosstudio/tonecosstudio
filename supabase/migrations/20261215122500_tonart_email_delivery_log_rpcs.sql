-- Edge correction B (stage-4 arbitration, 2026-12-15): port of the
-- email delivery log RPCs. create_email_delivery_log and
-- update_email_delivery_log only ever existed in the retired generation
-- (20260525085000) and answer PGRST202 today; the live send-email Edge
-- Function calls both around every direct email send, and the
-- email-delivery-webhook Edge calls update_email_delivery_log for
-- provider events.
-- Kept from the retired final form: both validators, every field
-- validation, the update allowlist (status, sent_at, opened_at,
-- clicked_at, bounced_at, error_message, provider_message_id,
-- retry_count) and the caller contract (create returns the new log id;
-- update takes a jsonb patch). The signatures are unchanged, so neither
-- Edge Function needs a code change.
-- Adapted to this lineage: the retired public.has_role(...) admin checks
-- become private_api.is_current_admin(); helpers are inlined under
-- search_path = '' with fully qualified names.
begin;

create or replace function public.email_log_validate_text(
  p_value text,
  p_field text,
  p_max_length integer,
  p_required boolean default true
)
returns text
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  v_value text := nullif(btrim(coalesce(p_value, '')), '');
begin
  if v_value is null then
    if p_required then
      raise exception '% is required', p_field using errcode = '22023';
    end if;
    return null;
  end if;

  if length(v_value) > p_max_length then
    raise exception '% exceeds maximum length', p_field using errcode = '22023';
  end if;

  return v_value;
end;
$fn$;

create or replace function public.email_log_validate_timestamp(
  p_value text,
  p_field text
)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $fn$
declare
  v_value text := nullif(btrim(coalesce(p_value, '')), '');
begin
  if v_value is null then
    return null;
  end if;

  return v_value::timestamptz;
exception
  when others then
    raise exception '% must be a valid timestamp', p_field using errcode = '22007';
end;
$fn$;

create or replace function public.create_email_delivery_log(
  p_user_id uuid,
  p_recipient_email text,
  p_email_type text,
  p_subject text,
  p_status text,
  p_provider text,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_auth_uid uuid := (select auth.uid());
  v_auth_role text := coalesce((select auth.role()), '');
  v_is_service_role boolean := coalesce((select auth.role()), '') = 'service_role';
  v_is_admin boolean := (select private_api.is_current_admin());
  v_effective_user_id uuid := p_user_id;
  v_recipient_email text;
  v_email_type text;
  v_subject text;
  v_status text;
  v_provider text;
  v_metadata jsonb := coalesce(p_metadata, '{}'::jsonb);
  v_log_id uuid;
begin
  if not v_is_service_role and v_auth_uid is null then
    raise exception 'Unauthenticated' using errcode = '42501';
  end if;

  if v_auth_role not in ('authenticated', 'service_role') then
    raise exception 'Insufficient privileges' using errcode = '42501';
  end if;

  if v_effective_user_id is null and not v_is_service_role then
    v_effective_user_id := v_auth_uid;
  end if;

  if not v_is_service_role
     and not v_is_admin
     and v_effective_user_id is distinct from v_auth_uid then
    raise exception 'Cannot create email logs for another user' using errcode = '42501';
  end if;

  v_recipient_email := lower(public.email_log_validate_text(p_recipient_email, 'recipient_email', 320, true));
  if v_recipient_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'recipient_email is invalid' using errcode = '22023';
  end if;

  v_email_type := public.email_log_validate_text(p_email_type, 'email_type', 80, true);
  v_subject := public.email_log_validate_text(p_subject, 'subject', 300, true);
  v_status := public.email_log_validate_text(p_status, 'status', 40, true);
  v_provider := public.email_log_validate_text(p_provider, 'provider', 80, true);

  if v_status not in ('pending', 'sent', 'failed', 'bounced', 'opened', 'clicked') then
    raise exception 'Invalid email log status' using errcode = '22023';
  end if;

  if jsonb_typeof(v_metadata) <> 'object' then
    raise exception 'metadata must be an object' using errcode = '22023';
  end if;

  insert into public.email_delivery_logs (
    user_id,
    recipient_email,
    email_type,
    subject,
    status,
    provider,
    metadata
  )
  values (
    v_effective_user_id,
    v_recipient_email,
    v_email_type,
    v_subject,
    v_status,
    v_provider,
    v_metadata
  )
  returning id into v_log_id;

  return v_log_id;
end;
$fn$;

create or replace function public.update_email_delivery_log(
  p_log_id uuid,
  p_updates jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_auth_uid uuid := (select auth.uid());
  v_auth_role text := coalesce((select auth.role()), '');
  v_is_service_role boolean := coalesce((select auth.role()), '') = 'service_role';
  v_is_admin boolean := (select private_api.is_current_admin());
  v_key text;
  v_value text;
  v_log public.email_delivery_logs%rowtype;
  v_updated_id uuid;
begin
  if p_log_id is null then
    raise exception 'log id is required' using errcode = '22023';
  end if;

  if not v_is_service_role and v_auth_uid is null then
    raise exception 'Unauthenticated' using errcode = '42501';
  end if;

  if v_auth_role not in ('authenticated', 'service_role') then
    raise exception 'Insufficient privileges' using errcode = '42501';
  end if;

  if p_updates is null or jsonb_typeof(p_updates) <> 'object' then
    raise exception 'Email log update payload must be an object' using errcode = '22023';
  end if;

  select *
    into v_log
    from public.email_delivery_logs
   where id = p_log_id;

  if v_log.id is null then
    raise exception 'Email delivery log not found' using errcode = 'P0002';
  end if;

  if not v_is_service_role
     and not v_is_admin
     and v_log.user_id is distinct from v_auth_uid then
    raise exception 'Cannot update email logs for another user' using errcode = '42501';
  end if;

  for v_key, v_value in select key, value from jsonb_each_text(p_updates)
  loop
    if v_key = 'status' then
      if v_value not in ('pending', 'sent', 'failed', 'bounced', 'opened', 'clicked') then
        raise exception 'Invalid email log status' using errcode = '22023';
      end if;
    elsif v_key in ('sent_at', 'opened_at', 'clicked_at', 'bounced_at') then
      perform public.email_log_validate_timestamp(v_value, v_key);
    elsif v_key = 'error_message' then
      perform public.email_log_validate_text(v_value, 'error_message', 1000, false);
    elsif v_key = 'provider_message_id' then
      perform public.email_log_validate_text(v_value, 'provider_message_id', 255, false);
    elsif v_key = 'retry_count' then
      if v_value !~ '^[0-9]+$' or v_value::integer > 20 then
        raise exception 'retry_count is invalid' using errcode = '22023';
      end if;
    else
      raise exception 'Unsupported email log field: %', v_key using errcode = '22023';
    end if;
  end loop;

  update public.email_delivery_logs
     set status = case when p_updates ? 'status' then p_updates->>'status' else status end,
         sent_at = case when p_updates ? 'sent_at'
           then public.email_log_validate_timestamp(p_updates->>'sent_at', 'sent_at')
           else sent_at
         end,
         opened_at = case when p_updates ? 'opened_at'
           then public.email_log_validate_timestamp(p_updates->>'opened_at', 'opened_at')
           else opened_at
         end,
         clicked_at = case when p_updates ? 'clicked_at'
           then public.email_log_validate_timestamp(p_updates->>'clicked_at', 'clicked_at')
           else clicked_at
         end,
         bounced_at = case when p_updates ? 'bounced_at'
           then public.email_log_validate_timestamp(p_updates->>'bounced_at', 'bounced_at')
           else bounced_at
         end,
         error_message = case when p_updates ? 'error_message'
           then public.email_log_validate_text(p_updates->>'error_message', 'error_message', 1000, false)
           else error_message
         end,
         retry_count = case when p_updates ? 'retry_count'
           then (p_updates->>'retry_count')::integer
           else retry_count
         end,
         provider_message_id = case when p_updates ? 'provider_message_id'
           then public.email_log_validate_text(p_updates->>'provider_message_id', 'provider_message_id', 255, false)
           else provider_message_id
         end,
         updated_at = now()
   where id = p_log_id
  returning id into v_updated_id;

  return v_updated_id;
end;
$fn$;

revoke all on function public.email_log_validate_text(text, text, integer, boolean)
  from public, anon, authenticated;
revoke all on function public.email_log_validate_timestamp(text, text)
  from public, anon, authenticated;
revoke all on function public.create_email_delivery_log(uuid, text, text, text, text, text, jsonb)
  from public, anon;
revoke all on function public.update_email_delivery_log(uuid, jsonb)
  from public, anon;

grant execute on function public.email_log_validate_text(text, text, integer, boolean)
  to service_role;
grant execute on function public.email_log_validate_timestamp(text, text)
  to service_role;
grant execute on function public.create_email_delivery_log(uuid, text, text, text, text, text, jsonb)
  to authenticated, service_role;
grant execute on function public.update_email_delivery_log(uuid, jsonb)
  to authenticated, service_role;

comment on function public.create_email_delivery_log(uuid, text, text, text, text, text, jsonb) is
  'Validated email delivery log creation. Blocks direct client table writes.';
comment on function public.update_email_delivery_log(uuid, jsonb) is
  'Validated email delivery log update for the log owner, admins, or service role.';

notify pgrst, 'reload schema';
commit;
