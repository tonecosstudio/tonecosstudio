-- Edge correction B (stage-4 arbitration, 2026-12-15): port of the
-- payment-proofs storage bucket. The live upload-payment-proof Edge
-- Function uploads to this bucket, but the bucket only ever existed in
-- the retired generation (20260915205745): the Storage API answers
-- NoSuchBucket today, so the upload fails before any database call.
-- Kept from the retired final form: private bucket, 5 MiB limit, the
-- jpeg/png/pdf allowlist and the two storage.objects policies (uploads
-- happen only through the service-role Edge Function; there is
-- intentionally NO insert/update policy for browser clients).
-- Adapted to this lineage: the retired public.has_role(...) checks become
-- private_api.is_current_admin(). Creating a bucket from a migration is
-- the November lineage's own pattern (payment-vouchers, 20261114140837).
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-proofs',
  'payment-proofs',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'application/pdf']::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "payment_proofs_select_owner_or_admin" on storage.objects;
drop policy if exists "payment_proofs_delete_admin" on storage.objects;
drop policy if exists "payment_proofs_insert_owner" on storage.objects;
drop policy if exists "payment_proofs_update_owner" on storage.objects;

create policy "payment_proofs_select_owner_or_admin"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'payment-proofs'
    and split_part(storage.objects.name, '/', 1) ~
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and (
      (select private_api.is_current_admin())
      or exists (
        select 1
          from public.manual_payments mp
         where mp.id::text = split_part(storage.objects.name, '/', 1)
           and mp.user_id = (select auth.uid())
      )
    )
  );

create policy "payment_proofs_delete_admin"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (select private_api.is_current_admin())
  );

comment on policy "payment_proofs_select_owner_or_admin" on storage.objects is
  'Payment proofs are private; only the payment owner or an administrator may read them.';
comment on policy "payment_proofs_delete_admin" on storage.objects is
  'Payment proof deletion is administrative. Browser clients cannot insert or update proof objects.';

commit;
