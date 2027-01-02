-- Busca de /modelos: quem procura "goku" vê primeiro o Goku. Antes a ordem era
-- só alfabética, e o personagem aparecia depois de cenários e de quem divide a
-- peça com ele. Sem busca, a ordem e a resposta continuam as mesmas. A posição
-- sai do próprio nome, então o cursor das páginas não muda.
begin;

create or replace function public.public_catalog_match_rank(p_name text, p_query text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name = p_query then 0
    when strpos(p_name, p_query || ' ') = 1 then 1
    when strpos(' ' || p_name || ' ', ' ' || p_query || ' ') > 0 then 2
    when strpos(p_name, p_query) > 0 then 3
    else 4
  end;
$$;
revoke all on function public.public_catalog_match_rank(text, text) from public, anon, authenticated;

create or replace function public.public_catalog_grouped_page(
  p_category text default null,
  p_franchise text default null,
  p_folder text default null,
  p_character_id text default null,
  p_attribute_id text default null,
  p_query text default null,
  p_global boolean default false,
  p_limit integer default 24,
  p_cursor text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
-- Planeja com os filtros de cada chamada: sem filtro, usa o índice dos grupos.
set plan_cache_mode = force_custom_plan
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  cursor_json jsonb := null;
  cursor_name text;
  cursor_franchise text;
  q text := public.public_catalog_normalize(p_query);
  items jsonb := '[]'::jsonb;
  total_groups bigint := 0;
  total_models bigint := 0;
  fetched integer := 0;
  last_name text;
  last_franchise text;
  rec record;
begin
  if p_cursor is not null then
    cursor_json := public.public_catalog_decode_group_cursor(p_cursor);
    if cursor_json is null then
      return jsonb_build_object('__status', 400);
    end if;
    cursor_name := cursor_json ->> 'name';
    cursor_franchise := cursor_json ->> 'franchise';
  end if;

  if p_folder is not null and not exists (
    select 1 from public.public_catalog_folders
    where category_slug = p_category
      and franchise_slug = p_franchise
      and path = p_folder
  ) then
    return jsonb_build_object('__status', 404);
  end if;

  select count(*), coalesce(sum(g.models), 0)
  into total_groups, total_models
  from (
    select count(*) as models
    from public.public_catalog_models m
    where ((coalesce(p_global, false) and public.is_tonecos_admin()) or m.telegram_preview is null)
      and (p_category is null or m.category_slug = p_category)
      and (p_franchise is null or m.franchise_slug = p_franchise)
      and (
        p_folder is null
        or m.folder_path = p_folder
        or m.folder_path like p_folder || '/%'
      )
      and (
        p_character_id is null
        or exists (
          select 1
          from jsonb_array_elements(m.tags) tag
          where tag ->> 'kind' = 'character'
            and tag ->> 'id' = p_character_id
        )
      )
      and (
        p_attribute_id is null
        or exists (
          select 1
          from jsonb_array_elements(m.tags) tag
          where tag ->> 'kind' in ('publisher', 'universe', 'sign', 'constellation')
            and tag ->> 'id' = p_attribute_id
        )
      )
      and (
        p_query is null
        or m.search_normalized like '%' || public.public_catalog_normalize(p_query) || '%'
      )
    group by public.public_catalog_normalize(m.name), m.franchise_slug
  ) g;

  for rec in
    with grouped as (
      select
        public.public_catalog_normalize(m.name) as group_name,
        m.franchise_slug,
        count(*)::integer as model_count,
        coalesce(sum(m.image_count), 0)::integer as image_count,
        min(m.id) as rep_id
      from public.public_catalog_models m
      where ((coalesce(p_global, false) and public.is_tonecos_admin()) or m.telegram_preview is null)
        and (p_category is null or m.category_slug = p_category)
        and (p_franchise is null or m.franchise_slug = p_franchise)
        and (
          p_folder is null
          or m.folder_path = p_folder
          or m.folder_path like p_folder || '/%'
        )
        and (
          p_character_id is null
          or exists (
            select 1
            from jsonb_array_elements(m.tags) tag
            where tag ->> 'kind' = 'character'
              and tag ->> 'id' = p_character_id
          )
        )
        and (
          p_attribute_id is null
          or exists (
            select 1
            from jsonb_array_elements(m.tags) tag
            where tag ->> 'kind' in ('publisher', 'universe', 'sign', 'constellation')
              and tag ->> 'id' = p_attribute_id
          )
        )
        and (
          p_query is null
          or m.search_normalized like '%' || public.public_catalog_normalize(p_query) || '%'
        )
        and (
          cursor_json is null
          or (p_query is null
              and (public.public_catalog_normalize(m.name), m.franchise_slug)
                  > (cursor_name, cursor_franchise))
          or (p_query is not null
              and (public.public_catalog_match_rank(public.public_catalog_normalize(m.name), q),
                   public.public_catalog_normalize(m.name), m.franchise_slug)
                  > (public.public_catalog_match_rank(cursor_name, q), cursor_name, cursor_franchise))
        )
      group by public.public_catalog_normalize(m.name), m.franchise_slug
      order by
        case when p_query is null then 0
             else public.public_catalog_match_rank(public.public_catalog_normalize(m.name), q) end,
        public.public_catalog_normalize(m.name), m.franchise_slug
      limit lim + 1
    )
    select
      g.group_name as group_name,
      g.franchise_slug as group_franchise,
      g.model_count as model_count,
      g.image_count as image_count,
      public.public_catalog_model_json(rep)
        || case
             when rep.telegram_preview is not null
               then jsonb_build_object(
                      'cover_storage_key', null,
                      'telegram_preview', rep.telegram_preview
                    )
             else '{}'::jsonb
           end as representative
    from grouped g
    join public.public_catalog_models rep on rep.id = g.rep_id
    order by
      case when p_query is null then 0
           else public.public_catalog_match_rank(g.group_name, q) end,
      g.group_name, g.franchise_slug
  loop
    fetched := fetched + 1;
    if fetched <= lim then
      items := items || jsonb_build_array(
        jsonb_build_object(
          'name', rec.group_name,
          'franchise_slug', rec.group_franchise,
          'model_count', rec.model_count,
          'image_count', rec.image_count,
          'representative', rec.representative
        )
      );
      last_name := rec.group_name;
      last_franchise := rec.group_franchise;
    end if;
  end loop;

  return jsonb_build_object(
    'items', items,
    'nextCursor',
    case
      when fetched > lim and last_name is not null
        then public.public_catalog_encode_group_cursor(last_name, last_franchise)
      else null
    end,
    'totalGroups', total_groups,
    'totalModels', total_models
  );
end;
$$;

commit;
