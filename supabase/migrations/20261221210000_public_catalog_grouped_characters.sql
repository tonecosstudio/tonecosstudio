-- Catálogo público agrupado por personagem (decisão do dono, 2026-12-21;
-- precisão do desenho também dele, no mesmo dia: TRÊS níveis).
--
-- O problema (DIAG-CATALOGO-DUP e ANALISE-CATALOGO-IMENSIDAO, 2026-12-21,
-- medidos no banco novo): a tabela public_catalog_models guarda POSTAGENS,
-- não esculturas — 23.039 linhas publicadas para 11.923 nomes distintos; a
-- listagem plana de /modelos mostra um card por postagem, então a vitrine
-- repete o mesmo personagem dezenas de vezes (o "muro de 2B": 45 cards).
--
-- O desenho aprovado (3 níveis, sem achatar nada):
--   1. a VITRINE (/modelos) agrupa por PERSONAGEM: um card por personagem;
--   2. a página do personagem lista os MODELOS dele, um card por modelo
--      (cada postagem é um modelo distinto — pose/versão diferente), com
--      paginação própria (564 personagens têm 6+ modelos; o maior, Goku,
--      tem 128 — não cabe "tudo aberto");
--   3. a ficha e a galeria seguem POR MODELO, como já são hoje
--      (public_catalog_model / public_catalog_gallery não mudam; medido:
--      62,6% dos modelos têm só a capa e 37,4% têm galeria real, padrão
--      dominante capa+3 — a ficha já trata os dois).
--
-- A CHAVE do agrupamento é em camadas (ANALISE-CATALOGO-IMENSIDAO §6.1):
--   * a camada CERTA é a de IDENTIDADES — catalog_character_identities tem
--     952 identidades registradas, mas catalog_curation_model_profiles (a
--     ligação modelo → identidade) tem 0 linhas hoje: nenhum modelo está
--     ligado a identidade nenhuma. O gancho já existe na API
--     (public_catalog_page aceita p_character_id); falta o DADO.
--   * a PONTE praticável agora é (nome normalizado, franquia): a chave
--     nome+pasta SOBRE-DIVIDE (13.759 grupos; o Goku se parte em 5 pastas;
--     1.455 nomes vivem em 2+ pastas = 9.434 modelos, 40,9% dos
--     publicados). Com (public_catalog_normalize(name), franchise_slug) —
--     a mesma normalização da busca — medem-se 12.528 personagens: o Goku
--     vira UM grupo de 128 modelos (franquia dragon-ball) e a 2B um grupo
--     de 45 modelos e 113 fotos. Limite conhecido da ponte, registrado:
--     566 nomes normalizados seguem partidos em 2+ franquias (parte é
--     legítima — Thor da Marvel × Thor de God of War —, parte é ruído de
--     baldes genéricos tratados como franquia); é a camada de identidades
--     que resolve, quando as ligações existirem.
--
-- Esta migration cria SOMENTE as duas RPCs de leitura dos níveis 1 e 2 e
-- os helpers de cursor delas, no mesmo padrão de public_catalog_page
-- (security definer, search_path vazio, cursor keyset base64url, sentinela
-- __status, grants só pras RPCs de página — os helpers de cursor ficam sem
-- grant, como public_catalog_encode_cursor/decode_cursor do cutover).
-- Nenhum dado é tocado e nenhuma RPC existente muda. A APLICAÇÃO desta
-- migration é ato posterior nomeado — este arquivo, sozinho, não altera
-- banco nenhum. Prova esperada na aplicação (consultas no relatório da
-- frente): totalGroups = 12.528 e totalModels = 23.039 na página sem
-- filtros; grupo ('2b', 'nier') com 45 modelos e 113 fotos; travessia
-- completa das páginas somando os mesmos totais.

-- ---------------------------------------------------------------------------
-- Cursor dos grupos: {name, franchise} — a âncora é o personagem (chave da
-- ponte: nome normalizado + slug da franquia), não um modelo nem uma pasta.
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_encode_group_cursor(
  p_name text,
  p_franchise text
)
returns text
language sql
immutable
as $$
  select rtrim(
    translate(
      regexp_replace(
        encode(
          convert_to(
            json_build_object(
              'name', p_name,
              'franchise', p_franchise
            )::text,
            'UTF8'
          ),
          'base64'
        ),
        '\s', '', 'g'
      ),
      '+/',
      '-_'
    ),
    '='
  );
$$;

create or replace function public.public_catalog_decode_group_cursor(
  p_cursor text
)
returns jsonb
language plpgsql
immutable
as $$
declare
  normalized text;
  decoded jsonb;
begin
  if p_cursor is null or p_cursor = '' then
    return null;
  end if;
  normalized := regexp_replace(p_cursor, '\s', '', 'g');
  normalized := translate(normalized, '-_', '+/');
  normalized := normalized || repeat('=', (4 - length(normalized) % 4) % 4);
  begin
    decoded := convert_from(decode(normalized, 'base64'), 'UTF8')::jsonb;
  exception when others then
    return null;
  end;
  if jsonb_typeof(decoded) <> 'object'
     or not (decoded ? 'name')
     or not (decoded ? 'franchise')
     or jsonb_typeof(decoded -> 'name') <> 'string'
     or jsonb_typeof(decoded -> 'franchise') <> 'string'
     or (decoded ->> 'name') = ''
     or (decoded ->> 'franchise') = '' then
    return null;
  end if;
  return decoded;
end;
$$;

-- ---------------------------------------------------------------------------
-- Nível 1: uma página de PERSONAGENS (grupos nome normalizado + franquia).
-- Os filtros são os mesmos de public_catalog_page, aplicados aos modelos
-- ANTES do agrupamento: um personagem aparece se ao menos um modelo dele
-- casa com o filtro, e as contagens do grupo descrevem os modelos que
-- casaram (o universo filtrado, nunca o catálogo inteiro disfarçado).
-- O representante é o primeiro modelo do grupo pela ordenação vigente
-- (lower(name), id — dentro do grupo, o menor id): a capa, as tags e o
-- nome de exibição do card são os dele. totalGroups/totalModels descrevem
-- o universo filtrado inteiro: são os contadores honestos da vitrine
-- (personagens × modelos).
-- ---------------------------------------------------------------------------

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
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  cursor_json jsonb := null;
  cursor_name text;
  cursor_franchise text;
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

  with filtered as (
    select m.*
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
  ),
  grouped as (
    select
      public.public_catalog_normalize(name) as group_name,
      franchise_slug,
      count(*)::integer as model_count,
      coalesce(sum(image_count), 0)::integer as image_count,
      (array_agg(id order by id))[1] as rep_id
    from filtered
    group by public.public_catalog_normalize(name), franchise_slug
  )
  select
    (select count(*) from grouped),
    (select count(*) from filtered)
  into total_groups, total_models;

  for rec in
    with filtered as (
      select m.*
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
    ),
    grouped as (
      select
        public.public_catalog_normalize(name) as group_name,
        franchise_slug,
        count(*)::integer as model_count,
        coalesce(sum(image_count), 0)::integer as image_count,
        (array_agg(id order by id))[1] as rep_id
      from filtered
      group by public.public_catalog_normalize(name), franchise_slug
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
    where (
      cursor_json is null
      or (g.group_name, g.franchise_slug) > (cursor_name, cursor_franchise)
    )
    order by g.group_name, g.franchise_slug
    limit lim + 1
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

-- ---------------------------------------------------------------------------
-- Nível 2: os MODELOS de um personagem (a mesma chave da ponte: nome
-- normalizado + franquia), publicados, na mesma forma de
-- public_catalog_page (items de model_json + nextCursor) e com o total do
-- grupo. Só publicados: a página do personagem é superfície pública;
-- revisão/prévia segue nas superfícies próprias. O cursor é o mesmo de
-- public_catalog_page ({name, id}); a âncora de nome tem que normalizar
-- pro nome do grupo — cursor de outro personagem é 400.
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_character_models(
  p_name text,
  p_franchise text default null,
  p_limit integer default 24,
  p_cursor text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  cursor_json jsonb := null;
  cursor_name text;
  cursor_id text;
  items jsonb := '[]'::jsonb;
  total_models bigint := 0;
  fetched integer := 0;
  last_name text;
  last_id text;
  rec public.public_catalog_models%rowtype;
begin
  if p_name is null or p_name = ''
     or p_franchise is null or p_franchise = '' then
    return jsonb_build_object('__status', 400);
  end if;

  if p_cursor is not null then
    cursor_json := public.public_catalog_decode_cursor(p_cursor);
    if cursor_json is null then
      return jsonb_build_object('__status', 400);
    end if;
    cursor_name := cursor_json ->> 'name';
    cursor_id := cursor_json ->> 'id';
    if public.public_catalog_normalize(cursor_name)
       <> public.public_catalog_normalize(p_name) then
      return jsonb_build_object('__status', 400);
    end if;
  end if;

  select count(*)
  into total_models
  from public.public_catalog_models m
  where m.telegram_preview is null
    and m.franchise_slug = p_franchise
    and public.public_catalog_normalize(m.name)
        = public.public_catalog_normalize(p_name);

  for rec in
    select m.*
    from public.public_catalog_models m
    where m.telegram_preview is null
      and m.franchise_slug = p_franchise
      and public.public_catalog_normalize(m.name)
          = public.public_catalog_normalize(p_name)
      and (
        cursor_json is null
        or (lower(m.name), m.id) > (lower(cursor_name), cursor_id)
      )
    order by lower(m.name), m.id
    limit lim + 1
  loop
    fetched := fetched + 1;
    if fetched <= lim then
      items := items || jsonb_build_array(
        public.public_catalog_model_json(rec)
      );
      last_name := rec.name;
      last_id := rec.id;
    end if;
  end loop;

  return jsonb_build_object(
    'items', items,
    'nextCursor',
    case
      when fetched > lim and last_id is not null
        then public.public_catalog_encode_cursor(last_name, last_id)
      else null
    end,
    'totalModels', total_models
  );
end;
$$;

-- Grants no padrão do cutover: só as RPCs de página são executáveis pelos
-- papéis do navegador; os helpers de cursor seguem internos (chamados de
-- dentro das funções security definer), como encode/decode_cursor.
grant execute on function public.public_catalog_grouped_page(text, text, text, text, text, text, boolean, integer, text) to anon, authenticated;
grant execute on function public.public_catalog_character_models(text, text, integer, text) to anon, authenticated;
