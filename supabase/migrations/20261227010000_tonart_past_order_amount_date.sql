-- Vendas antigas: a equipe também corrige valor e data do pedido.
-- A função muda de assinatura, então a anterior sai para não ficarem duas.
begin;

drop function public.admin_set_past_order(integer, text, text);

create function public.admin_set_past_order(
  p_number integer, p_status text, p_amount numeric, p_ordered_on date, p_note text
) returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  -- Um dia de folga: o servidor marca a hora em UTC.
  if p_ordered_on > current_date + 1 then
    raise exception 'PAST_ORDER_DATE_FUTURE' using errcode = '22023';
  end if;
  update public.past_orders
     set status = p_status, amount = p_amount, ordered_on = p_ordered_on,
         note = nullif(btrim(p_note), ''), updated_at = now(), updated_by = v_admin
   where number = p_number;
  if not found then
    raise exception 'PAST_ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$fn$;

revoke all on function public.admin_set_past_order(integer, text, numeric, date, text) from public, anon;
grant execute on function public.admin_set_past_order(integer, text, numeric, date, text) to authenticated;

notify pgrst, 'reload schema';
commit;
