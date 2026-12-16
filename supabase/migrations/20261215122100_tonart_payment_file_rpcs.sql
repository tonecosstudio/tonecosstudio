-- Edge correction B (stage-4 arbitration, 2026-12-15): port of the two
-- payment file RPCs whose absence breaks the live upload-payment-proof
-- Edge Function (record_payment_file_upload, PGRST202 today) and the admin
-- payment details screen (admin_delete_payment_file_record).
-- Kept from the retired final form (20260525072000): every validation, the
-- max-5-files rule, the first-file status transition on manual_payments
-- (pending/requires_info/rejected -> under_review, all values of the live
-- public.payment_status enum) and the return contract
-- { file, firstFile } that the Edge Function parses field by field.
-- Adapted to this lineage: the retired public.current_user_role() and
-- public.assert_admin_access() do not exist here; ownership is auth.uid()
-- and admin authority is private_api.is_current_admin(), the same idiom
-- as the November admin RPCs. The retired
-- log_security_incident_for_current_user is NOT ported: this lineage
-- already has the canonical logger (public.record_security_event over
-- public.security_events, 20261116080000) and the Edge Function now calls
-- it directly.
begin;

create or replace function public.record_payment_file_upload(
  p_payment_id uuid,
  p_file_name text,
  p_file_path text,
  p_file_size bigint,
  p_file_type text,
  p_thumbnail_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_user_id uuid := (select auth.uid());
  v_is_admin boolean := (select private_api.is_current_admin());
  v_file_name text := left(nullif(btrim(coalesce(p_file_name, '')), ''), 255);
  v_file_path text;
  v_thumbnail_path text;
  v_payment public.manual_payments%rowtype;
  v_existing_count integer;
  v_file public.payment_files%rowtype;
  v_first_file boolean;
begin
  if v_user_id is null then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  if p_payment_id is null then
    raise exception 'PAYMENT_ID_REQUIRED' using errcode = '22023';
  end if;

  if v_file_name is null or v_file_name ~ '[/\\]' or v_file_name ~ '[[:cntrl:]]' then
    raise exception 'INVALID_PAYMENT_FILE_NAME' using errcode = '22023';
  end if;

  if p_file_type not in ('image/jpeg', 'image/png', 'application/pdf') then
    raise exception 'INVALID_PAYMENT_FILE_TYPE' using errcode = '22023';
  end if;

  if p_file_size is null or p_file_size <= 0 or p_file_size > 5242880 then
    raise exception 'INVALID_PAYMENT_FILE_SIZE' using errcode = '22023';
  end if;

  v_file_path := public.validate_payment_file_path(p_file_path, p_payment_id, 'file_path', true);
  v_thumbnail_path := public.validate_payment_file_path(p_thumbnail_path, p_payment_id, 'thumbnail_path', false);

  select *
    into v_payment
    from public.manual_payments
   where id = p_payment_id
   for update;

  if not found then
    raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_payment.user_id <> v_user_id and not v_is_admin then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select count(*)
    into v_existing_count
    from public.payment_files
   where payment_id = p_payment_id;

  if v_existing_count >= 5 then
    raise exception 'MAX_PAYMENT_FILES_REACHED' using errcode = '22023';
  end if;

  insert into public.payment_files (
    payment_id,
    file_name,
    file_path,
    file_size,
    file_type,
    thumbnail_path,
    uploaded_by
  )
  values (
    p_payment_id,
    v_file_name,
    v_file_path,
    p_file_size,
    p_file_type,
    v_thumbnail_path,
    v_user_id
  )
  returning * into v_file;

  v_first_file := v_existing_count = 0;

  if v_first_file and v_payment.status::text in ('pending', 'requires_info', 'rejected') then
    update public.manual_payments
       set status = 'under_review',
           rejection_reason = null,
           updated_at = now()
     where id = p_payment_id;
  end if;

  return jsonb_build_object(
    'file', to_jsonb(v_file),
    'firstFile', v_first_file
  );
end;
$fn$;

create or replace function public.admin_delete_payment_file_record(
  p_file_id uuid,
  p_file_path text,
  p_thumbnail_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_file public.payment_files%rowtype;
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_file_id is null then
    raise exception 'PAYMENT_FILE_ID_REQUIRED' using errcode = '22023';
  end if;

  select *
    into v_file
    from public.payment_files
   where id = p_file_id
   for update;

  if not found then
    raise exception 'PAYMENT_FILE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_file.file_path is distinct from p_file_path
    or v_file.thumbnail_path is distinct from p_thumbnail_path then
    raise exception 'PAYMENT_FILE_PATH_MISMATCH' using errcode = '22023';
  end if;

  delete from public.payment_files
   where id = p_file_id;

  return jsonb_build_object('success', true, 'fileId', p_file_id);
end;
$fn$;

revoke all on function public.record_payment_file_upload(uuid, text, text, bigint, text, text)
  from public, anon;
revoke all on function public.admin_delete_payment_file_record(uuid, text, text)
  from public, anon;

grant execute on function public.record_payment_file_upload(uuid, text, text, bigint, text, text)
  to authenticated, service_role;
grant execute on function public.admin_delete_payment_file_record(uuid, text, text)
  to authenticated, service_role;

comment on function public.record_payment_file_upload(uuid, text, text, bigint, text, text) is
  'Authenticated payment owner/admin payment proof metadata creation with first-file status transition.';
comment on function public.admin_delete_payment_file_record(uuid, text, text) is
  'Admin-only payment proof metadata deletion after storage path verification.';

notify pgrst, 'reload schema';
commit;
