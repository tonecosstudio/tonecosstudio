-- Cópia de segurança pelo painel: o plano gratuito não guarda cópias do banco.
-- Só o admin chama. Ficam de fora segredos, fotos, comprovantes e o catálogo importado.
begin;

create function public.admin_backup()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_table text;
  v_rows jsonb;
  v_tables jsonb := '{}'::jsonb;
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  foreach v_table in array array[
    'public.profiles', 'public.quotes', 'public.quote_events', 'public.order_progress',
    'public.payment_files', 'public.customer_notes', 'public.tonart_quote_requests',
    'public.collector_pieces', 'public.piece_claims', 'public.piece_claim_items',
    'public.tonecos_coin_entries', 'public.collection_interest', 'public.collection_requests',
    'public.collection_models', 'public.public_catalog_overrides', 'public.public_catalog_hidden',
    'public.public_catalog_featured', 'private_api.online_payments', 'private_api.tonart_legal_acceptances', 'public.collections',
    'public.system_settings', 'public.subscription_plans', 'public.subscriptions',
    'public.subscription_deliveries', 'public.tonart_commercial_offers',
    'public.manual_payments', 'public.quote_payments', 'public.bonus_pieces'
  ] loop
    if to_regclass(v_table) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from %s t',
                     to_regclass(v_table)) into v_rows;
      v_tables := v_tables || jsonb_build_object(split_part(v_table, '.', 2), v_rows);
    end if;
  end loop;
  return jsonb_build_object('generated_at', now(), 'tables', v_tables);
end;
$fn$;

revoke all on function public.admin_backup() from public, anon;
grant execute on function public.admin_backup() to authenticated;

commit;
