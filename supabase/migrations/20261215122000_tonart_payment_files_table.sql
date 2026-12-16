-- Edge correction B (stage-4 arbitration, 2026-12-15): port of the
-- payment_files table that the live upload-payment-proof Edge Function and
-- the client payment-file services read/write. The table only ever existed
-- in the retired generation (20260525072000); the November lineage never
-- recreated it, so every call against it fails with PGRST205 today.
-- Kept from the retired final form: the table shape, the indexes and the
-- validate_payment_file_path helper. Adapted to this lineage: admin
-- authority is private_api.is_current_admin() (there is no
-- public.current_user_role() and no profiles.role here), RLS follows the
-- canonical November pattern (ENABLE + FORCE, own-row-or-admin SELECT for
-- authenticated, explicit service_role policy, writes only through the
-- SECURITY DEFINER RPCs of the companion migration).
begin;

create table public.payment_files (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.manual_payments(id) on delete cascade,
  file_name text not null,
  file_path text not null,
  file_size bigint,
  file_type text,
  thumbnail_path text,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index idx_payment_files_payment_id
  on public.payment_files (payment_id);
create index idx_payment_files_uploaded_by
  on public.payment_files (uploaded_by);
create unique index idx_payment_files_file_path_unique
  on public.payment_files (file_path);

alter table public.payment_files enable row level security;
alter table public.payment_files force row level security;

create policy payment_files_select_own_or_admin
  on public.payment_files
  for select to authenticated
  using (
    uploaded_by = (select auth.uid())
    or exists (
      select 1
        from public.manual_payments mp
       where mp.id = payment_files.payment_id
         and mp.user_id = (select auth.uid())
    )
    or (select private_api.is_current_admin())
  );

create policy payment_files_service_role_all
  on public.payment_files
  for all to service_role
  using (true) with check (true);

revoke all on table public.payment_files from public, anon, authenticated, service_role;
grant select on table public.payment_files to authenticated;
grant select, insert, update, delete on table public.payment_files to service_role;

comment on table public.payment_files is
  'Payment proof file metadata for manual payments. Written only by record_payment_file_upload; read by the owner, the payment owner, or an admin.';

create or replace function public.validate_payment_file_path(
  p_path text,
  p_payment_id uuid,
  p_field text,
  p_required boolean default true
)
returns text
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  v_path text := nullif(btrim(coalesce(p_path, '')), '');
  v_prefix text := p_payment_id::text || '/';
begin
  if v_path is null then
    if p_required then
      raise exception 'PAYMENT_FILE_PATH_REQUIRED:%', p_field using errcode = '22023';
    end if;
    return null;
  end if;

  if length(v_path) > 512
    or left(v_path, 1) = '/'
    or v_path like '%..%'
    or position(v_prefix in v_path) <> 1
    or substring(v_path from length(v_prefix) + 1) !~ '^[A-Za-z0-9_.-]+$'
    or v_path ~ '[[:cntrl:]]' then
    raise exception 'INVALID_PAYMENT_FILE_PATH:%', p_field using errcode = '22023';
  end if;

  return v_path;
end;
$fn$;

revoke all on function public.validate_payment_file_path(text, uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.validate_payment_file_path(text, uuid, text, boolean)
  to service_role;

comment on function public.validate_payment_file_path(text, uuid, text, boolean) is
  'Validates that a payment proof storage path lives under the payment id prefix. Internal helper for the payment file RPCs.';

notify pgrst, 'reload schema';
commit;
