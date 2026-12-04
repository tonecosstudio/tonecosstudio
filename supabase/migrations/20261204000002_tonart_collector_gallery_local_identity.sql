
drop function if exists public.tonart_collector_gallery_page(integer,timestamptz,uuid,text,text,text,text);
create function public.tonart_collector_gallery_page(
  p_limit integer default 49,
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_classification_status text default null,
  p_studio text default null,
  p_franchise text default null,
  p_search text default null
)
returns table (
  id uuid, local_id text, asset_id uuid, created_at timestamptz, message_id bigint,
  file_name text, source_title text, post_title text, storage_path text,
  preview_path text, sha256 text, mime_type text, file_size bigint,
  classification_status text, studio text, franchise text,
  character_name text, curated_folder text, duplicate_state text, duplicate_of uuid
)
language sql stable security invoker set search_path = ''
as $$
  select
    o.id, o.local_id, o.asset_id, o.created_at, o.telegram_message_id, o.file_name,
    s.chat_title || case when s.topic_title <> '' then ' / ' || s.topic_title else '' end,
    p.title, a.storage_path, coalesce(a.preview_path, a.webp_path, a.storage_path),
    a.sha256, a.original_mime, a.original_size,
    o.classification_status, o.studio, o.franchise, o.character_name,
    o.curated_folder, o.duplicate_state, o.duplicate_of
  from public.tonart_collector_occurrences o
  join public.tonart_collector_sources s on s.id = o.source_id
  join public.tonart_collector_posts p on p.id = o.post_id
  left join public.tonart_collector_assets a on a.id = o.asset_id
  where (select private_api.is_current_admin())
    and (p_cursor_created_at is null or (o.created_at, o.id) < (p_cursor_created_at, p_cursor_id))
    and (p_classification_status is null or o.classification_status = p_classification_status)
    and (p_studio is null or o.studio = p_studio)
    and (p_franchise is null or o.franchise = p_franchise)
    and (nullif(btrim(p_search), '') is null or o.search_vector @@ websearch_to_tsquery('simple', p_search))
  order by o.created_at desc, o.id desc
  limit least(greatest(coalesce(p_limit, 49), 1), 73);
$$;
revoke all on function public.tonart_collector_gallery_page(integer,timestamptz,uuid,text,text,text,text) from public, anon;
grant execute on function public.tonart_collector_gallery_page(integer,timestamptz,uuid,text,text,text,text) to authenticated;
