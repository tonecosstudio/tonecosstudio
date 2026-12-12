create or replace function public.tonart_collector_machine_gallery_taxonomy(
  p_classification_status text default null,
  p_search text default null
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with base as (
    select
      coalesce(nullif(btrim(o.studio), ''), 'Sem Studio') as studio,
      coalesce(nullif(btrim(o.franchise), ''), 'Sem franquia') as franchise,
      o.post_id,
      o.id
    from public.tonart_collector_occurrences o
    where (p_classification_status is null or o.classification_status = p_classification_status)
      and (
        nullif(btrim(p_search), '') is null
        or o.search_vector @@ websearch_to_tsquery('simple', p_search)
      )
  ), franchise_groups as (
    select
      studio,
      franchise,
      count(distinct post_id)::bigint as models,
      count(*)::bigint as records
    from base
    group by studio, franchise
  ), studio_groups as (
    select
      studio,
      sum(models)::bigint as models,
      sum(records)::bigint as records,
      count(*)::bigint as franchise_count,
      jsonb_agg(
        jsonb_build_object('name', franchise, 'models', models, 'records', records)
        order by franchise
      ) as franchises
    from franchise_groups
    group by studio
  )
  select jsonb_build_object(
    'studios', coalesce(
      jsonb_agg(jsonb_build_object(
        'name', studio,
        'models', models,
        'records', records,
        'franchise_count', franchise_count,
        'franchises', franchises
      ) order by studio),
      '[]'::jsonb
    ),
    'total_models', coalesce(sum(models), 0),
    'total_records', coalesce(sum(records), 0)
  )
  from studio_groups;
$function$;

revoke all on function public.tonart_collector_machine_gallery_taxonomy(text, text)
  from public, anon, authenticated;
grant execute on function public.tonart_collector_machine_gallery_taxonomy(text, text)
  to service_role;