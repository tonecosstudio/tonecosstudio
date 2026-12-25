-- Comprovante de pedido volta a poder ser enviado.
--
-- 20261114140837 liberou quotes/<cliente>/<pedido>/<arquivo> no cofre
-- payment-vouchers. 20261114155000 recriou as três regras só com
-- subscriptions/ e o envio de comprovante de pedido passou a ser recusado.
-- Aqui as duas partes ficam juntas. O caminho de assinaturas não muda.
begin;

-- O pedido é do cliente e está esperando pagamento.
create function private_api.can_upload_quote_voucher(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select p_name ~ '^quotes/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]{10,16}-[0-9a-f]{16}\.(jpg|jpeg|png|pdf)$'
     and split_part(p_name, '/', 2) = (select auth.uid())::text
     and exists (
       select 1 from public.quotes q
        where q.id::text = split_part(p_name, '/', 3)
          and q.user_id = (select auth.uid())
          and q.status = 'answered'
          and q.payment_link_sent_at is not null
          and coalesce(q.payment_status::text, 'pending') not in ('under_review', 'fully_paid'));
$fn$;

-- Comprovante já ligado a um pedido ou pagamento é prova: o cliente não apaga.
create function private_api.is_quote_voucher_in_use(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists (select 1 from public.quotes q where q.payment_voucher_path = p_name)
      or exists (select 1 from public.quote_payments p where p.payment_voucher_path = p_name);
$fn$;

revoke all on function private_api.can_upload_quote_voucher(text), private_api.is_quote_voucher_in_use(text) from public, anon;
grant execute on function private_api.can_upload_quote_voucher(text), private_api.is_quote_voucher_in_use(text) to authenticated;

drop policy if exists payment_vouchers_select_owner_or_admin on storage.objects;
create policy payment_vouchers_select_owner_or_admin on storage.objects
  for select to authenticated using (
    bucket_id = 'payment-vouchers'
    and ((select private_api.is_current_admin())
         or (split_part(name, '/', 1) in ('subscriptions', 'quotes')
             and split_part(name, '/', 2) = (select auth.uid())::text)));

drop policy if exists payment_vouchers_insert_owner on storage.objects;
create policy payment_vouchers_insert_owner on storage.objects
  for insert to authenticated with check (
    bucket_id = 'payment-vouchers'
    and ((split_part(name, '/', 1) = 'subscriptions'
          and split_part(name, '/', 2) = (select auth.uid())::text
          and split_part(name, '/', 3) ~ '^[0-9]{10,16}-[0-9a-f]{16}\.(jpg|jpeg|png|pdf)$'
          and split_part(name, '/', 4) = '')
         or private_api.can_upload_quote_voucher(name)));

drop policy if exists payment_vouchers_delete_owner_or_admin on storage.objects;
create policy payment_vouchers_delete_owner_or_admin on storage.objects
  for delete to authenticated using (
    bucket_id = 'payment-vouchers'
    and ((select private_api.is_current_admin())
         or (split_part(name, '/', 1) = 'subscriptions'
             and split_part(name, '/', 2) = (select auth.uid())::text)
         or (split_part(name, '/', 1) = 'quotes'
             and split_part(name, '/', 2) = (select auth.uid())::text
             and not private_api.is_quote_voucher_in_use(name))));

commit;
