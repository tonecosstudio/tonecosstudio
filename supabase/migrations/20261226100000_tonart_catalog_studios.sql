-- Estúdios e categorias: controle interno do que aparece na loja e em que ordem.
--
-- O nome do estúdio fica só em `private_api` e no painel da equipe. A loja
-- recebe apenas o efeito: peça fora, em destaque, por último ou "Miniatura".
-- Nada é apagado: o que sai vai para "Ocultos" com o motivo e volta sozinho.
begin;
set local statement_timeout = '10min';

create table private_api.catalog_studios (
  key text primary key check (key ~ '^[a-z0-9]+$'),
  name text not null check (length(name) <= 120),
  style text not null default 'colecionavel' check (style in ('colecionavel', 'miniatura')),
  shelf text not null default 'normal' check (shelf in ('destaque', 'normal', 'fim', 'fora')),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create table private_api.catalog_piece_sources (
  model_id text primary key,
  studio_key text not null references private_api.catalog_studios(key),
  caption_name text,
  caption_version text
);
create index catalog_piece_sources_studio_idx on private_api.catalog_piece_sources (studio_key);

alter table private_api.public_catalog_category_names add column in_store boolean not null default true;
alter table public.public_catalog_models add column shelf_rank smallint not null default 0;
alter table public.public_catalog_models drop constraint public_catalog_models_piece_type_check;
alter table public.public_catalog_models add constraint public_catalog_models_piece_type_check
  check (piece_type in ('estatueta', 'busto', 'diorama', 'chibi', 'miniatura', 'objeto'));
update private_api.public_catalog_category_names set name = 'Originais' where slug = 'originais-do-studio';

-- Nome da legenda pronto para a loja, ou nada quando não serve.
create function private_api.catalog_caption_name(p_line text)
returns text language sql immutable set search_path = ''
as $fn$
  select case when v ~ '[[:alpha:]]{2}' and length(v) <= 48
                   and v !~* '(nsfw|postagem|\m(pack|bundle|wave|kit|stl|studios?)\M|vol\.|[0-9]{4,})'
              then v end
    from (select btrim(regexp_replace(
            regexp_replace(
              regexp_replace(
                regexp_replace(coalesce(p_line, ''), '\msuper saiyan\M', 'Super Saiyajin', 'gi'),
                '\msaiyan\M', 'Saiyajin', 'gi'),
              '^kid +(.+)$', '\1 criança', 'i'),
            '\s*\mbust\M\s*', ' ', 'gi')) as v) t;
$fn$;

-- Linhas de produto que levam o nome de um estúdio.
create function private_api.catalog_is_studio_line(p_slug text)
returns boolean language sql stable set search_path = ''
as $fn$
  select p_slug ~ '^(archvillain|b3dserk)-'
      or exists (select 1 from private_api.catalog_studios
                  where key = regexp_replace(coalesce(p_slug, ''), '[^a-z0-9]', '', 'g'));
$fn$;

-- Liga peças novas ao estúdio pela impressão digital da foto.
create function private_api.catalog_link_sources()
returns integer language plpgsql security definer set search_path = ''
as $fn$
declare v_total integer;
begin
  create temporary table catalog_files on commit drop as
    select a.webp_sha256 as sha,
           regexp_replace(public.public_catalog_normalize(o.studio), '[^a-z0-9]', '', 'g') as key,
           min(btrim(o.studio)) as name,
           count(*) as total,
           min(p.title) filter (where p.title like '%▪%') as title
      from public.tonart_collector_assets a
      join public.tonart_collector_occurrences o on o.asset_id = a.id
      left join public.tonart_collector_posts p on p.id = o.post_id
     where o.studio is not null and a.webp_sha256 is not null
     group by 1, 2;
  delete from catalog_files where key = '';
  create index on catalog_files (sha);
  analyze catalog_files;

  create temporary table catalog_new on commit drop as
    select distinct on (i.model_id) i.model_id, f.key, f.name,
           btrim(split_part(substring(f.title from '▪️? *([^' || chr(10) || ']*)'), ' - ', 1)) as caption_name,
           btrim(substring(f.title from 'Vers[ãa]o *: *([^' || chr(10) || ']*)')) as caption_version
      from public.public_catalog_images i
      join catalog_files f on f.sha = i.source_sha256
     where not exists (select 1 from private_api.catalog_piece_sources s where s.model_id = i.model_id)
     order by i.model_id, (i.position = 0) desc, (f.title is null), f.total desc, f.key;

  insert into private_api.catalog_studios (key, name)
  select distinct on (key) key, name from catalog_new order by key, name
  on conflict (key) do nothing;
  insert into private_api.catalog_piece_sources (model_id, studio_key, caption_name, caption_version)
  select model_id, key, caption_name, caption_version from catalog_new;
  get diagnostics v_total = row_count;
  drop table catalog_files, catalog_new;
  return v_total;
end;
$fn$;

-- ---------------------------------------------------------------- organizar
create or replace function private_api.public_catalog_organize(m public.public_catalog_models)
returns public.public_catalog_models language plpgsql stable set search_path = ''
as $fn$
declare
  v_fix private_api.public_catalog_name_fixes%rowtype;
  v_series private_api.public_catalog_series%rowtype;
  v_label text;
  v_base text;
  v_note text;
  v_name_words text[];
  v_label_words text[];
  v_marks text := public.public_catalog_normalize(coalesce(m.name, '') || ' ' || coalesce(m.variant_name, ''));
  v_category text := m.category_slug;
  v_source private_api.catalog_piece_sources%rowtype;
  v_studio private_api.catalog_studios%rowtype;
  v_version text;
  v_caption text;
begin
  m.piece_type := case
    when v_category in ('acessorios-props', 'veiculos') then 'objeto'
    when v_category = 'chibis' or v_marks ~ '\mchibi' then 'chibi'
    when v_marks ~ '\mbust(o|os|)\M' then 'busto'
    when v_marks ~ '\mdiorama' then 'diorama'
    -- Já organizada antes: a categoria não diz mais o formato.
    else case when m.piece_type in ('objeto', 'chibi') then m.piece_type else 'estatueta' end end;

  select * into v_series from private_api.public_catalog_series where slug = m.franchise_slug;
  if v_series.moved_to is not null then
    select * into v_series from private_api.public_catalog_series where slug = v_series.moved_to;
  end if;
  if v_series.slug is not null then
    m.franchise_slug := v_series.slug;
    m.franchise_name := v_series.name;
    m.category_slug := v_series.category_slug;
  end if;
  select name into m.category_name from private_api.public_catalog_category_names where slug = m.category_slug;
  m.category_name := coalesce(m.category_name, v_series.name, m.category_slug);

  select * into v_fix from private_api.public_catalog_name_fixes where model_id = m.id;
  if found then
    m.name := v_fix.name;
    m.character_name := v_fix.character_name;
  else
    select t ->> 'label' into v_label from jsonb_array_elements(m.tags) t
     where t ->> 'kind' = 'character' and btrim(coalesce(t ->> 'label', '')) <> '' limit 1;
    -- Pokémon vinha com o número da Pokédex colado no nome.
    v_label := btrim(regexp_replace(v_label, '(^|[ ,])[0-9]{3,4} (?=[[:alpha:]])', '\1', 'g'));
    v_label := regexp_replace(v_label, '\s*\((post misto|postagem)\)$', '', 'i');
    -- Vários personagens na mesma foto.
    v_label := regexp_replace(v_label, '\s*\((packs?|bundle)\M[^)]*\)$', ' (conjunto)', 'i');
    v_base := btrim(regexp_replace(regexp_replace(m.name, '\s*\((packs?|bundle)\M[^)]*\)$', ' - conjunto', 'i'),
                                   '\s*\([^()]*\)\s*$', ''));
    if v_base = '' then v_base := m.name; end if;
    v_note := private_api.public_catalog_clean_note(substring(m.name from '\(([^()]*)\)\s*$'));
    if v_label is not null and v_label <> '' then
      v_name_words := private_api.public_catalog_words(v_base);
      v_label_words := private_api.public_catalog_words(v_label);
      -- Nome que diz mais que a ficha ("Goku SSJ4") fica. Igual, mais curto,
      -- traduzido ou sem nada em comum, vale a ficha.
      if not (v_name_words && v_label_words)
         or (cardinality(v_name_words) <= cardinality(v_label_words)
             and public.public_catalog_normalize(v_base) !~ '^(super|kid|evil|fat) buu$') then
        v_base := v_label;
      end if;
      m.character_name := v_label;
    else
      -- Sem ficha: o personagem já definido vale, para a versão não virar outro.
      m.character_name := coalesce(nullif(m.character_name, ''), v_base);
    end if;
    -- O formato já aparece no card; não precisa repetir no nome.
    if v_note is not null and public.public_catalog_normalize(v_note) !~ '^(busto|diorama|chibi|conjunto|packs?|bundle|packs? .*)$'
       and position(public.public_catalog_normalize(v_note) in public.public_catalog_normalize(v_base)) = 0 then
      v_note := btrim(regexp_replace(v_note, '\m(busto|diorama)\M', '', 'gi'), ' ,;+&·—-');
      if v_note ~ '[[:alpha:]]{3}' then
        v_base := v_base || ' (' || upper(left(v_note, 1)) || substr(v_note, 2) || ')';
      end if;
    end if;
    v_base := replace(v_base, ' - conjunto', ' (conjunto)');
    m.character_name := replace(m.character_name, ' - conjunto', ' (conjunto)');
    m.name := left(regexp_replace(v_base, '\s+', ' ', 'g'), 160);
  end if;

  select character_name into v_label from private_api.public_catalog_character_aliases
   where franchise_slug = m.franchise_slug and alias = m.character_name;
  if found then
    if m.name = m.character_name then m.name := v_label; end if;
    m.character_name := v_label;
  end if;
  -- Ficha de origem: estúdio (interno) e o que a legenda da foto dizia.
  select * into v_source from private_api.catalog_piece_sources where model_id = m.id;
  select * into v_studio from private_api.catalog_studios where key = v_source.studio_key;
  m.shelf_rank := case v_studio.shelf when 'destaque' then 1 when 'fim' then -1 else 0 end;

  -- Versão ("Goku Baby") quando a peça só tinha o nome do personagem.
  v_caption := private_api.catalog_caption_name(v_source.caption_name);
  if v_caption is not null and v_fix.model_id is null and m.name = m.character_name
     and private_api.public_catalog_words(v_caption) @> private_api.public_catalog_words(m.name)
     and cardinality(private_api.public_catalog_words(v_caption))
         > cardinality(private_api.public_catalog_words(m.name)) then
    m.name := v_caption;
  end if;

  v_version := public.public_catalog_normalize(coalesce(v_source.caption_version, ''));
  if m.piece_type = 'estatueta' then
    m.piece_type := case
      when v_version ~ 'chibi' then 'chibi'
      when v_version ~ 'bust' and v_version !~ 'full ?size' then 'busto'
      when v_version ~ 'diorama' and v_version !~ 'full ?size' then 'diorama'
      when v_studio.style = 'miniatura' then 'miniatura'
      when v_version ~ '\m(2[5-9]|3[0-9]|40) ?mm' and v_version !~ '(1/[0-9]|\m([5-9][0-9]|[1-9][0-9]{2}) ?mm)' then 'miniatura'
      else 'estatueta' end;
  end if;

  -- Nome de estúdio nunca vai para a loja: nem como série, nem no texto.
  m.collection := case when m.collection ~* 'telegram' then null else m.collection end;
  if m.category_slug = 'originais-do-studio' and private_api.catalog_is_studio_line(m.franchise_slug) then
    m.search_normalized := btrim(replace(m.search_normalized, public.public_catalog_normalize(m.franchise_name), ''));
    m.franchise_slug := 'criacoes-originais';
    m.franchise_name := 'Criações originais';
  end if;
  if length(v_studio.key) >= 6 then
    m.search_normalized := btrim(replace(m.search_normalized, public.public_catalog_normalize(v_studio.name), ''));
  end if;

  m.character_key := public.public_catalog_normalize(m.character_name);

  -- A busca acha pelo nome novo, pela ficha e pelo formato, sem perder o original.
  select string_agg(w, ' ') into v_label from unnest(array[
      public.public_catalog_normalize(m.name), m.character_key,
      public.public_catalog_normalize(m.franchise_name), m.piece_type]) w
   where position(w in m.search_normalized) = 0;
  if v_label is not null then
    m.search_normalized := btrim(v_label || ' ' || m.search_normalized);
  end if;
  return m;
end;
$fn$;

create or replace function public.public_catalog_browse(
  p_category text default null, p_franchise text default null, p_type text default null,
  p_query text default null, p_sort text default 'popular',
  p_limit integer default 36, p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path = ''
set plan_cache_mode = force_custom_plan
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 36), 1), 60);
  v_offset integer := least(greatest(coalesce(p_offset, 0), 0), 20000);
  v_query text := nullif(btrim(left(public.public_catalog_normalize(coalesce(p_query, '')), 80)), '');
  v_words text[] := (
    select array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      from regexp_split_to_table(v_query, '\s+') w where w <> '');
  v_result jsonb;
begin
  with hits as (
    select m.id, m.character_key, m.franchise_slug, m.piece_type, m.image_count, m.shelf_rank,
           m.name = m.character_name as plain,
           -- Exato, começo do nome, o resto: entre os iguais, vence quem tem mais versões.
           case when v_query is null then 0
                else least(2, public.public_catalog_match_rank(m.character_key, v_query),
                           public.public_catalog_match_rank(public.public_catalog_normalize(m.name), v_query)) end as rank
      from public.public_catalog_models m
     where m.telegram_preview is null
       and (p_category is null or m.category_slug = p_category)
       and (p_franchise is null or m.franchise_slug = p_franchise)
       and (v_words is null or m.search_normalized like all (v_words))
  ), types as (
    select piece_type, count(*) as total from hits group by 1
  ), groups as (
    select character_key, franchise_slug, count(*)::integer as models, sum(image_count)::integer as images,
           min(rank) as rank, max(shelf_rank) as shelf,
           (array_agg(id order by rank, shelf_rank desc, plain desc, (piece_type = 'estatueta') desc, image_count desc, id))[1] as rep
      from hits where p_type is null or piece_type = p_type group by 1, 2
  ), page as (
    select g.*, row_number() over (
             order by g.rank, (g.shelf < 0), case when v_query is null then 0 else -g.shelf end,
                      case when p_sort = 'az' then 0 else -g.models end, g.character_key, g.franchise_slug) as n
      from groups g order by n limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'model_count', p.models, 'image_count', p.images,
                'representative', public.public_catalog_model_json(r)) order by p.n)
               from page p join public.public_catalog_models r on r.id = p.rep), '[]'::jsonb),
    'total_groups', (select count(*) from groups),
    'total_models', (select coalesce(sum(models), 0) from groups),
    'types', coalesce((select jsonb_object_agg(piece_type, total) from types), '{}'::jsonb))
    into v_result;
  return v_result;
end;
$$;

create or replace function public.public_catalog_character_models(
  p_name text, p_franchise text default null, p_limit integer default 24, p_cursor text default null,
  p_type text default null
) returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  v_key text := public.public_catalog_normalize(p_name);
  v_cursor jsonb;
  v_after smallint;
  v_items jsonb;
  v_last public.public_catalog_models%rowtype;
  v_more boolean;
begin
  if coalesce(v_key, '') = '' or coalesce(p_franchise, '') = '' then
    return jsonb_build_object('__status', 400);
  end if;
  if p_cursor is not null then
    v_cursor := public.public_catalog_decode_cursor(p_cursor);
    if v_cursor is null then return jsonb_build_object('__status', 400); end if;
  end if;
  -- O cursor guarda nome e código; o destaque dele é lido da própria peça.
  if v_cursor is not null then
    select shelf_rank into v_after from public.public_catalog_models where id = v_cursor ->> 'id';
  end if;
  with page as (
    select m as model, row_number() over (order by m.shelf_rank desc, lower(m.name), m.id) as n
      from public.public_catalog_models m
     where m.telegram_preview is null and m.franchise_slug = p_franchise and m.character_key = v_key
       and (p_type is null or m.piece_type = p_type)
       and (v_cursor is null
            or (-m.shelf_rank, lower(m.name), m.id)
               > (-coalesce(v_after, 0), lower(v_cursor ->> 'name'), v_cursor ->> 'id'))
     order by m.shelf_rank desc, lower(m.name), m.id limit lim + 1
  )
  select coalesce(jsonb_agg(public.public_catalog_model_json(model) order by n) filter (where n <= lim), '[]'::jsonb),
         count(*) > lim
    into v_items, v_more from page;
  if v_more then
    select * into v_last from public.public_catalog_models where id = v_items -> (lim - 1) ->> 'id';
  end if;
  return jsonb_build_object('items', v_items,
    'nextCursor', case when v_more then public.public_catalog_encode_cursor(v_last.name, v_last.id) end,
    'totalModels', (select count(*) from public.public_catalog_models m
                     where m.telegram_preview is null and m.franchise_slug = p_franchise and m.character_key = v_key
                       and (p_type is null or m.piece_type = p_type)),
    'types', (select coalesce(jsonb_object_agg(t.piece_type, t.total), '{}'::jsonb) from (
                select m.piece_type, count(*) as total from public.public_catalog_models m
                 where m.telegram_preview is null and m.franchise_slug = p_franchise and m.character_key = v_key
                 group by 1) t));
end;
$$;

-- ------------------------------------------------------- entrar e sair da loja
create function private_api.catalog_is_out(p_model_id text, p_category text)
returns boolean language sql stable set search_path = ''
as $fn$
  select exists (select 1 from private_api.catalog_piece_sources s
                   join private_api.catalog_studios t on t.key = s.studio_key
                  where s.model_id = p_model_id and t.shelf = 'fora')
      or exists (select 1 from private_api.public_catalog_category_names c
                  where c.slug = p_category and not c.in_store);
$fn$;

-- Aplica as escolhas: devolve o que voltou a valer e tira o que saiu.
create function private_api.catalog_apply_shelf()
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  create temporary table catalog_back on commit drop as
    select * from public.public_catalog_hidden h
     where h.reason in ('Estúdio fora da loja', 'Categoria fora da loja')
       and not private_api.catalog_is_out(h.model_id, h.snapshot ->> 'category_slug');
  delete from public.public_catalog_hidden h using catalog_back b where b.model_id = h.model_id;
  insert into public.public_catalog_models
  select (jsonb_populate_record(null::public.public_catalog_models, b.snapshot)).* from catalog_back b;
  insert into public.public_catalog_images
  select i.* from catalog_back b,
         jsonb_populate_recordset(null::public.public_catalog_images, b.images) i;
  drop table catalog_back;

  insert into public.public_catalog_hidden (model_id, slug, name, snapshot, images, reason)
  select m.id, m.slug, m.name, to_jsonb(m),
         coalesce((select jsonb_agg(to_jsonb(i) order by i.position)
                     from public.public_catalog_images i where i.model_id = m.id), '[]'::jsonb),
         case when exists (select 1 from private_api.public_catalog_category_names c
                            where c.slug = m.category_slug and not c.in_store)
              then 'Categoria fora da loja' else 'Estúdio fora da loja' end
    from public.public_catalog_models m
   where m.telegram_preview is null and private_api.catalog_is_out(m.id, m.category_slug);
  delete from public.public_catalog_models m using public.public_catalog_hidden h where h.model_id = m.id;

  perform public.public_catalog_rebuild();
end;
$fn$;

create function private_api.catalog_require_admin()
returns void language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
end;
$fn$;

-- ------------------------------------------------------------------- painel
create function public.admin_catalog_shelves()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  perform private_api.catalog_require_admin();
  return jsonb_build_object(
    'studios', coalesce((select jsonb_agg(jsonb_build_object(
          'key', t.key, 'name', t.name, 'style', t.style, 'shelf', t.shelf, 'pieces', n.total)
        order by (t.shelf = 'normal'), n.total desc, lower(t.name))
      from private_api.catalog_studios t
      join (select studio_key, count(*) as total from private_api.catalog_piece_sources group by 1) n
        on n.studio_key = t.key), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
          'slug', c.slug, 'name', c.name, 'in_store', c.in_store,
          'pieces', (select count(*) from public.public_catalog_models m
                      where m.category_slug = c.slug and m.telegram_preview is null)
                  + (select count(*) from public.public_catalog_hidden h
                      where h.reason = 'Categoria fora da loja' and h.snapshot ->> 'category_slug' = c.slug))
        order by c.position)
      from private_api.public_catalog_category_names c), '[]'::jsonb));
end;
$fn$;

create function public.admin_set_catalog_studio(p_key text, p_shelf text, p_style text)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  perform private_api.catalog_require_admin();
  update private_api.catalog_studios
     set shelf = p_shelf, style = p_style, updated_at = now(), updated_by = (select auth.uid())
   where key = p_key;
  if not found then
    raise exception 'CATALOG_STUDIO_NOT_FOUND' using errcode = 'P0002';
  end if;
  update public.public_catalog_models m set name = m.name
    from private_api.catalog_piece_sources s where s.model_id = m.id and s.studio_key = p_key;
  perform private_api.catalog_apply_shelf();
end;
$fn$;

create function public.admin_set_catalog_category(p_slug text, p_in_store boolean)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  perform private_api.catalog_require_admin();
  update private_api.public_catalog_category_names set in_store = p_in_store where slug = p_slug;
  if not found then
    raise exception 'CATALOG_CATEGORY_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform private_api.catalog_apply_shelf();
end;
$fn$;

-- Depois de publicar peças novas: liga ao estúdio e aplica as escolhas.
create function public.admin_sync_catalog_studios()
returns integer language plpgsql security definer set search_path = ''
as $fn$
declare v_total integer;
begin
  perform private_api.catalog_require_admin();
  v_total := private_api.catalog_link_sources();
  update public.public_catalog_models set name = name
   where shelf_rank = 0 and id in (select model_id from private_api.catalog_piece_sources);
  perform private_api.catalog_apply_shelf();
  return v_total;
end;
$fn$;

-- ------------------------------------------------------------- primeira carga
select private_api.catalog_link_sources();
-- Escolha do dono: L.A. Figures aparece primeiro.
update private_api.catalog_studios set shelf = 'destaque' where key = 'lafigures';
-- Estúdios de miniatura de mesa (32 mm).
update private_api.catalog_studios set style = 'miniatura'
 where key in ('onepagerules', 'epicminiatures', 'castnplay', 'archvillaingames', 'arbiterminiatures',
               'atlanforge', 'titanforgeminiatures', 'artisanguild', 'thedragontrapperslodge',
               'dmstash', 'lootstudios');
update public.public_catalog_models set name = name where true;
select public.public_catalog_rebuild();

revoke all on private_api.catalog_studios, private_api.catalog_piece_sources from public, anon, authenticated;
revoke all on function private_api.catalog_caption_name(text), private_api.catalog_is_studio_line(text),
  private_api.catalog_link_sources(), private_api.catalog_is_out(text, text),
  private_api.catalog_apply_shelf(), private_api.catalog_require_admin() from public, anon, authenticated;
revoke all on function public.admin_catalog_shelves(), public.admin_set_catalog_studio(text, text, text),
  public.admin_set_catalog_category(text, boolean), public.admin_sync_catalog_studios() from public, anon;
grant execute on function public.admin_catalog_shelves(), public.admin_set_catalog_studio(text, text, text),
  public.admin_set_catalog_category(text, boolean), public.admin_sync_catalog_studios() to authenticated;

notify pgrst, 'reload schema';
commit;
