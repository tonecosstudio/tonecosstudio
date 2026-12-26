-- Nomes em português e versões reconhecidas pelas fotos (Goku e Vegeta).
begin;

create function private_api.catalog_polish_name(p_name text, p_franchise text)
returns text language plpgsql immutable set search_path = ''
as $fn$
declare
  v text := p_name;
  r record;
  v_tail text := lower(btrim(coalesce(p_franchise, '')));
  v_head text;
  v_sep text;
begin
  if v is null then return v; end if;
  for r in
    select * from (values
      (1, '\msuper saiyan\M', 'Super Saiyajin'),
      (2, '\mozaru\M', 'Oozaru'),
      (3, '\s*\(crian[çc]a\)', ' criança'),
      (4, '\s*\|.*$', ''),
      (5, '\s+(miniature\s+|anime\s+)?(figure|figurine)$', ''),
      (6, '\s+miniature$', ''),
      (7, '\s+sculpture(\s*#\s*\d+)?$', ''),
      (8, '\s+portrait$', ''),
      (9, '\s*\(comic version\)|\s+comic version$', ' (quadrinhos)'),
      (10, '^classic\s+(.+)$', '\1 clássico'),
      (11, '\mbaby groot\M', 'Groot bebê'),
      (12, '^(.+?)\s+helmet$', 'Capacete de \1'),
      (13, '^frankenstein[''’]s monster', 'Monstro de Frankenstein'),
      (14, '\malice in wonderland\M', 'Alice no País das Maravilhas'),
      (15, '\mdarth vader\s+return of (the )?jedi\M', 'Darth Vader (O Retorno de Jedi)'),
      (16, '\mgandalf the white\M', 'Gandalf, o Branco'),
      (17, '\mgoku in the cloud\M', 'Goku na nuvem'),
      (18, '\mgoku in dyno\M', 'Goku'),
      (19, '\s*\(super saiyajin\)', ' Super Saiyajin'),
      (20, '\s*[(-]?\s*\m(the )?last of us\M\)?$', ' (The Last of Us)'),
      (21, '^(?!.*\m(weapons?|arms|stairs|scaffoldings|terrain|heads|bits)\M)(.+?)\s+and\s+(?!the\M)', '\1 e ')
    ) t(n, pattern, replacement) order by n
  loop
    v := regexp_replace(v, r.pattern, r.replacement, 'gi');
  end loop;
  -- tira a franquia repetida no fim do nome ("Jinx League of Legends")
  if v_tail <> '' and length(v) > length(v_tail) and right(lower(v), length(v_tail)) = v_tail
     and v_tail <> 'the last of us' then
    v_head := left(v, length(v) - length(v_tail));
    v_sep := substring(v_head from '(\s*[-–:]\s*|\s+)$');
    if v_sep is not null then
      v_head := btrim(left(v_head, length(v_head) - length(v_sep)));
      if (v_sep ~ '\s[-–]\s|:\s' or position(' ' in v_tail) > 0)
         and length(v_head) >= 3
         and v_head !~* '\m(of|de|do|da|the|o|a|and|e|vs|in|no|na|from)$' then
        v := v_head;
      end if;
    end if;
  end if;
  v := btrim(regexp_replace(v, '\s{2,}', ' ', 'g'));
  return case when v = '' then p_name else v end;
end;
$fn$;

create or replace function private_api.public_catalog_organize(m public.public_catalog_models)
returns public.public_catalog_models language plpgsql stable set search_path = ''
as $fn$
declare v_name text; v_character text;
begin
  m := private_api.public_catalog_organize_base(m);
  v_name := private_api.catalog_polish_name(m.name, m.franchise_name);
  v_character := private_api.catalog_polish_name(m.character_name, m.franchise_name);
  if v_character is distinct from m.character_name then
    m.character_name := v_character;
    m.character_key := public.public_catalog_normalize(v_character);
  end if;
  if v_name is distinct from m.name then
    m.name := v_name;
    if position(public.public_catalog_normalize(v_name) in m.search_normalized) = 0 then
      m.search_normalized := public.public_catalog_normalize(v_name) || ' ' || m.search_normalized;
    end if;
  end if;
  return m;
end;
$fn$;

revoke all on function private_api.catalog_polish_name(text, text),
  private_api.public_catalog_organize(public.public_catalog_models) from public, anon, authenticated;

create temporary table catalog_photo_labels (slug text primary key, name text, character_name text) on commit drop;
insert into catalog_photo_labels values
  ('dragon-ball-goku-ssj4-3', 'Goku Super Saiyajin 4', 'Goku'),
  ('dragon-ball-goku-super-saiyan-4-1-3-173056', 'Goku Super Saiyajin 4', 'Goku'),
  ('dragon-ball-goku-super-saiyan-4-1-148295', 'Goku Super Saiyajin 4', 'Goku'),
  ('dragon-ball-goku-super-saiyan-4-1-1-173054', 'Goku Super Saiyajin 4', 'Goku'),
  ('dragon-ball-legacy-goku-goku-18', 'Goku Super Saiyajin 4', 'Goku'),
  ('dragon-ball-goku-super-saiyan-4-1-2-173055', 'Goku Super Saiyajin 4', 'Goku'),
  ('dragon-ball-goku-super-saiyan-4-1-4-173057', 'Goku Super Saiyajin 4', 'Goku'),
  ('dragon-ball-legacy-goku-goku-1-ee0c634ad5', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-1128', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-12789', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-12875', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-17469', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-505', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-506', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-607', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-824', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-12771', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-20229', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-20275', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-893', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-12839', 'Goku Super Saiyajin 4', 'Goku'),
  ('goku-19794', 'Goku Super Saiyajin 4', 'Goku'),
  ('dragon-ball-goku-fogo-close-rosto-109784', 'Goku Super Saiyajin 3', 'Goku'),
  ('dragon-ball-goku-super-saiyan-3-1-181644', 'Goku Super Saiyajin 3', 'Goku'),
  ('dragon-ball-goku-super-saiyan-bust-variant-105725', 'Goku Super Saiyajin 3', 'Goku'),
  ('dragon-ball-goku-super-saiyan-figure-104650', 'Goku Super Saiyajin 3', 'Goku'),
  ('dragon-ball-goku-ssj3-standing-1-181011', 'Goku Super Saiyajin 3', 'Goku'),
  ('dragon-ball-goku-super-saiyan-bust-variant-105722', 'Goku Super Saiyajin 3', 'Goku'),
  ('dragon-ball-goku-super-saiyan-3-1-177125', 'Goku Super Saiyajin 3', 'Goku'),
  ('goku-15185', 'Goku Super Saiyajin 3', 'Goku'),
  ('goku-17488', 'Goku Super Saiyajin 3', 'Goku'),
  ('goku-19174', 'Goku Super Saiyajin 3', 'Goku'),
  ('goku-20073', 'Goku Super Saiyajin 3', 'Goku'),
  ('goku-20232', 'Goku Super Saiyajin 3', 'Goku'),
  ('goku-21135', 'Goku Super Saiyajin 3', 'Goku'),
  ('goku-522', 'Goku Super Saiyajin 3', 'Goku'),
  ('goku-20291', 'Goku Super Saiyajin 3', 'Goku'),
  ('goku-17501', 'Goku Super Saiyajin 2', 'Goku'),
  ('dragon-ball-legacy-goku-goku-12', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-legacy-goku-goku-17', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-legacy-goku-goku-19', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-legacy-goku-goku-16', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-goku-super-saiyan-bust-variant-105724', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-goku-super-saiyan-bust-variant-105723', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-goku-fogo-frente-109782', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-legacy-goku-goku-2', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-goku-orange-fire-statue-112262', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-goku-fogo-close-corpo-109783', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-legacy-goku-goku-9', 'Goku Super Saiyajin', 'Goku'),
  ('goku-1480', 'Goku Super Saiyajin', 'Goku'),
  ('goku-20245', 'Goku Super Saiyajin', 'Goku'),
  ('goku-21103', 'Goku Super Saiyajin', 'Goku'),
  ('goku-21107', 'Goku Super Saiyajin', 'Goku'),
  ('goku-21146', 'Goku Super Saiyajin', 'Goku'),
  ('goku-3304', 'Goku Super Saiyajin', 'Goku'),
  ('goku-455', 'Goku Super Saiyajin', 'Goku'),
  ('goku-590', 'Goku Super Saiyajin', 'Goku'),
  ('goku-672', 'Goku Super Saiyajin', 'Goku'),
  ('goku-678', 'Goku Super Saiyajin', 'Goku'),
  ('goku-690', 'Goku Super Saiyajin', 'Goku'),
  ('goku-20286', 'Goku Super Saiyajin', 'Goku'),
  ('goku-21275', 'Goku Super Saiyajin', 'Goku'),
  ('dragon-ball-goku-super-saiyan-god-1-181204', 'Goku Super Saiyajin Deus', 'Goku'),
  ('goku-21234', 'Goku Super Saiyajin Deus', 'Goku'),
  ('dragon-ball-goku-super-saiyajin-blue-98936', 'Goku Super Saiyajin Blue', 'Goku'),
  ('goku-21271', 'Goku Super Saiyajin Blue', 'Goku'),
  ('dragon-ball-ultra-instinct-goku-bust-76457', 'Goku Instinto Superior', 'Goku'),
  ('dragon-ball-goku-ultra-instinct-2', 'Goku Instinto Superior', 'Goku'),
  ('dragon-ball-goku-ultra-instinct-1-177488', 'Goku Instinto Superior', 'Goku'),
  ('dragon-ball-goku-ultra-instinct-head-option-1-132772', 'Goku Instinto Superior', 'Goku'),
  ('dragon-ball-goku-ultra-instinct-blue-aura-1-182201', 'Goku Instinto Superior', 'Goku'),
  ('dragon-ball-legacy-goku-goku-11', 'Goku Instinto Superior', 'Goku'),
  ('goku-17496', 'Goku Instinto Superior', 'Goku'),
  ('goku-20218', 'Goku Instinto Superior', 'Goku'),
  ('goku-20258', 'Goku Instinto Superior', 'Goku'),
  ('goku-20262', 'Goku Instinto Superior', 'Goku'),
  ('goku-20812', 'Goku Instinto Superior', 'Goku'),
  ('goku-21117', 'Goku Instinto Superior', 'Goku'),
  ('goku-21224', 'Goku Instinto Superior', 'Goku'),
  ('goku-21245', 'Goku Instinto Superior', 'Goku'),
  ('goku-21297', 'Goku Instinto Superior', 'Goku'),
  ('goku-2929', 'Goku Instinto Superior', 'Goku'),
  ('goku-3364', 'Goku Instinto Superior', 'Goku'),
  ('goku-17714', 'Goku Instinto Superior', 'Goku'),
  ('goku-21249', 'Goku Instinto Superior', 'Goku'),
  ('goku-689', 'Goku Instinto Superior', 'Goku'),
  ('dragon-ball-legacy-goku-goku-20', 'Goku Kaioken', 'Goku'),
  ('dragon-ball-goku-card-solo-111002', 'Goku Kaioken', 'Goku'),
  ('goku-1236', 'Goku Kaioken', 'Goku'),
  ('goku-20251', 'Goku Kaioken', 'Goku'),
  ('dragon-ball-legacy-goku-goku-14', 'Goku criança', 'Goku'),
  ('dragon-ball-goku-sunglasses-chibi-1-139446', 'Goku criança', 'Goku'),
  ('dragon-ball-goku-child-chibi-1-180860', 'Goku criança', 'Goku'),
  ('dragon-ball-goku-chibi-dragon-ball-1-183477', 'Goku criança', 'Goku'),
  ('dragon-ball-goku-kid-figure-120041', 'Goku criança', 'Goku'),
  ('goku-13039', 'Goku criança', 'Goku'),
  ('goku-17746', 'Goku criança', 'Goku'),
  ('goku-19153', 'Goku criança', 'Goku'),
  ('goku-20237', 'Goku criança', 'Goku'),
  ('goku-20242', 'Goku criança', 'Goku'),
  ('goku-477', 'Goku criança', 'Goku'),
  ('goku-529', 'Goku criança', 'Goku'),
  ('goku-629', 'Goku criança', 'Goku'),
  ('goku-658', 'Goku criança', 'Goku'),
  ('goku-680', 'Goku criança', 'Goku'),
  ('goku-691', 'Goku criança', 'Goku'),
  ('goku-7030', 'Goku criança', 'Goku'),
  ('goku-488', 'Goku criança', 'Goku'),
  ('dragon-ball-goku-snow-globe-108176', 'Goku bebê', 'Goku'),
  ('dragon-ball-goku-snow-globe-105083', 'Goku bebê', 'Goku'),
  ('goku-1025', 'Goku bebê', 'Goku'),
  ('goku-1212', 'Goku vs Broly', 'Goku'),
  ('goku-837', 'Goku vs Janemba', 'Goku'),
  ('goku-13400', 'Goku vs Freeza', 'Goku'),
  ('goku-573', 'Goku e Chi-Chi', 'Goku'),
  ('dragon-ball-goku-oozaru-2-181393', 'Goku Oozaru', 'Goku'),
  ('dragon-ball-goku-oozaru-1-179239', 'Goku Oozaru', 'Goku'),
  ('dragon-ball-goku-journey-to-the-west-1-174184', 'Goku Saiyuki', 'Goku'),
  ('goku-918', 'Goku e dinossauro', 'Goku'),
  ('goku-945', 'Goku na Nuvem Voadora', 'Goku'),
  ('dragon-ball-legacy-vegeta-vegeta-14', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-super-saiyan-vegeta-back-115846', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-super-saiyajin-110396', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-super-saiyan-chibi-1-181295', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-blue-suit-figure-11-119888', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-blue-suit-figure-10-119887', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-super-saiyan-energia-110398', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-blue-suit-figure-12-119889', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-super-saiyan-6-181660', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-super-saiyan-base-azul-110394', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-legacy-vegeta-vegeta-10', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-1-3-172590', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-legacy-vegeta-vegeta-15', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-1-4-172591', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-blue-suit-figure-9-119886', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-12748', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-17476', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-19166', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-20274', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-20588', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-21143', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-21268', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-21272', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-486', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('vegeta-644', 'Vegeta Super Saiyajin', 'Vegeta'),
  ('dragon-ball-vegeta-super-saiyan-1-183184', 'Majin Vegeta', 'Vegeta'),
  ('dragon-ball-super-saiyan-vegeta-figures-115844', 'Majin Vegeta', 'Vegeta'),
  ('dragon-ball-legacy-vegeta-vegeta-22', 'Majin Vegeta', 'Vegeta'),
  ('dragon-ball-vegeta-blue-suit-1-115845', 'Majin Vegeta', 'Vegeta'),
  ('dragon-ball-legacy-vegeta-vegeta-32', 'Vegeta Super Saiyajin 4', 'Vegeta'),
  ('dragon-ball-vegeta-ssj4', 'Vegeta Super Saiyajin 4', 'Vegeta'),
  ('dragon-ball-vegeta-super-saiyan-4-moon-1-179974', 'Vegeta Super Saiyajin 4', 'Vegeta'),
  ('vegeta-1129', 'Vegeta Super Saiyajin 4', 'Vegeta'),
  ('dragon-ball-vegeta-ultra-ego', 'Vegeta Super Saiyajin Blue', 'Vegeta'),
  ('vegeta-19900', 'Vegeta Super Saiyajin Blue', 'Vegeta'),
  ('dragon-ball-vegeta-purple-aura-statue-close-112211', 'Vegeta Ultra Ego', 'Vegeta'),
  ('dragon-ball-vegeta-purple-aura-statue-front-112210', 'Vegeta Ultra Ego', 'Vegeta'),
  ('dragon-ball-vegeta-ultra-ego-2', 'Vegeta Ultra Ego', 'Vegeta'),
  ('vegeta-21613', 'Vegeta Ultra Ego', 'Vegeta'),
  ('vegeta-739', 'Vegeta Ultra Ego', 'Vegeta');

insert into private_api.public_catalog_name_fixes (model_id, name, character_name)
select m.id, l.name, l.character_name
  from catalog_photo_labels l join public.public_catalog_models m on m.slug = l.slug
on conflict (model_id) do update set name = excluded.name, character_name = excluded.character_name;

update public.public_catalog_models m set name = name
 where m.id in (select m2.id from catalog_photo_labels l join public.public_catalog_models m2 on m2.slug = l.slug)
    or private_api.catalog_polish_name(m.name, m.franchise_name) is distinct from m.name
    or private_api.catalog_polish_name(m.character_name, m.franchise_name) is distinct from m.character_name;
select public.public_catalog_rebuild();

commit;
