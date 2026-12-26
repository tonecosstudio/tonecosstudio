-- Busca: a mesma peça é achada pelo nome em português, em inglês ou pelo apelido.
begin;

create table if not exists private_api.catalog_search_synonyms (
  group_id integer not null,
  term text not null check (term = public.public_catalog_normalize(term)),
  primary key (group_id, term)
);
alter table private_api.catalog_search_synonyms enable row level security;
revoke all on private_api.catalog_search_synonyms from public, anon, authenticated;

delete from private_api.catalog_search_synonyms;
insert into private_api.catalog_search_synonyms (group_id, term)
select n, unnest(string_to_array(terms, '|')) from (values
  (1, 'homem-aranha|spider-man|homem aranha|spider man|spiderman'),
  (2, 'homem de ferro|iron man|iron-man|ironman'),
  (3, 'capitao america|captain america'),
  (4, 'mulher-maravilha|mulher maravilha|wonder woman'),
  (5, 'viuva negra|black widow'),
  (6, 'pantera negra|black panther'),
  (7, 'coringa|joker'),
  (8, 'arlequina|harley quinn'),
  (9, 'demolidor|daredevil'),
  (10, 'justiceiro|punisher'),
  (11, 'doutor destino|doctor doom|dr doom'),
  (12, 'doutor estranho|doctor strange'),
  (13, 'mulher-hulk|she-hulk|mulher hulk|she hulk'),
  (14, 'mulher-gato|catwoman|mulher gato'),
  (15, 'hera venenosa|poison ivy|era venenosa'),
  (16, 'capuz vermelho|red hood'),
  (17, 'lanterna verde|green lantern'),
  (18, 'motoqueiro fantasma|ghost rider'),
  (19, 'surfista prateado|silver surfer'),
  (20, 'feiticeira escarlate|scarlet witch'),
  (21, 'gaviao arqueiro|hawkeye'),
  (22, 'tartarugas ninja|ninja turtles|tmnt'),
  (23, 'cavaleiros do zodiaco|saint seiya|knights of the zodiac|cdz'),
  (24, 'demon slayer|kimetsu no yaiba|kimetsu'),
  (25, 'attack on titan|shingeki no kyojin|ataque de titan|ataque dos titas|shingeki'),
  (26, 'my hero|boku no hero'),
  (27, 'senhor dos aneis|lord of the rings'),
  (28, 'game of thrones|guerra dos tronos'),
  (29, 'world of warcraft|wow'),
  (30, 'dragon ball|dragonball|dbz'),
  (31, 'one piece|onepiece'),
  (32, 'star wars|guerra nas estrelas'),
  (33, 'bob esponja|spongebob'),
  (34, 'de volta para o futuro|back to the future'),
  (35, 'capacete|helmet'),
  (36, 'freeza|frieza'),
  (37, 'vegetto|vegito'),
  (38, 'super saiyajin|super saiyan|ssj'),
  (39, 'goku|kakaroto|kakarot'),
  (40, 'homem-formiga|ant-man|homem formiga|ant man'),
  (41, 'star-lord|senhor das estrelas|star lord'),
  (42, 'exterminador do futuro|terminator'),
  (43, 'caca-fantasmas|ghostbusters|caca fantasmas'),
  (44, 'sexta-feira 13|friday the 13th|sexta feira 13'),
  (45, 'mestres do universo|he-man|he man'),
  (46, 'caveira vermelha|red skull'),
  (47, 'carnificina|carnage'),
  (48, 'super-homem|superman|super homem')
) g(n, terms);

-- O que a pessoa digitou e as outras formas de dizer a mesma coisa (até 6).
create or replace function private_api.catalog_search_alternatives(p_query text)
returns text[] language sql stable security definer set search_path = ''
as $fn$
  with q as (select ' ' || regexp_replace(p_query, '\s+', ' ', 'g') || ' ' as text),
  hit as (
    select s.group_id, s.term from private_api.catalog_search_synonyms s, q
     where strpos(q.text, ' ' || s.term || ' ') > 0
     order by length(s.term) desc, s.group_id limit 1
  )
  select (array_agg(alt order by (alt <> p_query), alt))[1:6] from (
    select p_query as alt where p_query is not null
    union
    select btrim(replace(q.text, ' ' || hit.term || ' ', ' ' || s.term || ' '))
      from q, hit join private_api.catalog_search_synonyms s using (group_id)
  ) a;
$fn$;
revoke all on function private_api.catalog_search_alternatives(text) from public, anon, authenticated;

-- Palavras de uma busca no formato do LIKE.
create or replace function private_api.catalog_search_patterns(p_query text)
returns text[] language sql immutable set search_path = ''
as $fn$
  select array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%')
    from regexp_split_to_table(p_query, '\s+') w where w <> '';
$fn$;
revoke all on function private_api.catalog_search_patterns(text) from public, anon, authenticated;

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
  v_alts text[] := private_api.catalog_search_alternatives(v_query);
  w1 text[] := private_api.catalog_search_patterns(v_alts[1]);
  w2 text[] := private_api.catalog_search_patterns(v_alts[2]);
  w3 text[] := private_api.catalog_search_patterns(v_alts[3]);
  w4 text[] := private_api.catalog_search_patterns(v_alts[4]);
  w5 text[] := private_api.catalog_search_patterns(v_alts[5]);
  w6 text[] := private_api.catalog_search_patterns(v_alts[6]);
  v_result jsonb;
begin
  with hits as (
    select m.id, m.character_key, m.franchise_slug, m.piece_type, m.image_count, m.shelf_rank,
           m.name = m.character_name as plain,
           -- Exato, começo do nome, o resto: entre os iguais, vence quem tem mais versões.
           case when v_query is null then 0
                else least(2, (
                  select min(least(public.public_catalog_match_rank(m.character_key, a),
                                   public.public_catalog_match_rank(public.public_catalog_normalize(m.name), a)))
                    from unnest(v_alts) a)) end as rank
      from public.public_catalog_models m
     where m.telegram_preview is null
       and (p_category is null or m.category_slug = p_category)
       and (p_franchise is null or m.franchise_slug = p_franchise)
       and (w1 is null
            or m.search_normalized like all (w1) or m.search_normalized like all (w2)
            or m.search_normalized like all (w3) or m.search_normalized like all (w4)
            or m.search_normalized like all (w5) or m.search_normalized like all (w6))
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

notify pgrst, 'reload schema';
commit;
