
create or replace function public.tonart_collector_dashboard()
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'sources', (select count(*) from public.tonart_collector_sources),
    'posts', (select count(*) from public.tonart_collector_posts),
    'occurrences', (select count(*) from public.tonart_collector_occurrences),
    'assets', (select count(*) from public.tonart_collector_assets),
    'stored_assets', (select count(*) from public.tonart_collector_assets where storage_status = 'stored'),
    'stored_bytes', (select coalesce(sum(original_size),0) from public.tonart_collector_assets where storage_status = 'stored'),
    'pending_uploads', (select count(*) from public.tonart_collector_assets where storage_status in ('queued','uploading')),
    'pending_bytes', (select coalesce(sum(original_size),0) from public.tonart_collector_assets where storage_status in ('queued','uploading')),
    'failed_uploads', (select count(*) from public.tonart_collector_assets where storage_status = 'failed'),
    'unclassified', (select count(*) from public.tonart_collector_occurrences where classification_status = 'unclassified'),
    'duplicate_occurrences', (select count(*) from public.tonart_collector_occurrences where duplicate_state in ('same_asset','candidate','confirmed')),
    'last_activity_at', (select max(created_at) from public.tonart_collector_audit_events)
  );
end;
$$;
revoke all on function public.tonart_collector_dashboard() from public, anon;
grant execute on function public.tonart_collector_dashboard() to authenticated;
