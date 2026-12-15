create or replace function public.tonart_collector_gallery_taxonomy(
  p_classification_status text default null,
  p_search text default null
)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (
    with base as (
      select
        coalesce(nullif(btrim(o.studio), ''), 'Sem Studio') as studio,
        coalesce(nullif(btrim(o.franchise), ''), 'Sem franquia') as franchise,
        o.post_id, o.id
      from public.tonart_collector_occurrences o
      where (p_classification_status is null or o.classification_status = p_classification_status)
        and (nullif(btrim(p_search), '') is null or o.search_vector @@ websearch_to_tsquery('simple', p_search))
    ), franchise_groups as (
      select studio, franchise, count(distinct post_id)::bigint as models, count(*)::bigint as records
      from base group by studio, franchise
    ), studio_groups as (
      select studio,
        sum(models)::bigint as models,
        sum(records)::bigint as records,
        count(*)::bigint as franchise_count,
        jsonb_agg(jsonb_build_object('name', franchise, 'models', models, 'records', records) order by franchise) as franchises
      from franchise_groups group by studio
    )
    select jsonb_build_object(
      'studios', coalesce(jsonb_agg(jsonb_build_object('name', studio, 'models', models, 'records', records,
        'franchise_count', franchise_count, 'franchises', franchises) order by studio), '[]'::jsonb),
      'total_models', coalesce(sum(models), 0),
      'total_records', coalesce(sum(records), 0)
    ) from studio_groups
  );
end;
$$;

revoke all on function public.tonart_collector_gallery_taxonomy(text,text) from public, anon;
grant execute on function public.tonart_collector_gallery_taxonomy(text,text) to authenticated;
