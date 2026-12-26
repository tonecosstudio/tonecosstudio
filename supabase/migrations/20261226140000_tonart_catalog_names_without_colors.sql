-- Cores saem dos nomes: o cliente escolhe a pintura, a foto é só referência.
begin;

create or replace function private_api.catalog_polish_name(p_name text, p_franchise text)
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
      (21, '^(?!.*\m(weapons?|arms|stairs|scaffoldings|terrain|heads|bits)\M)(.+?)\s+and\s+(?!the\M)', '\1 e '),
      -- Cor é escolha do cliente: não entra no nome. Nomes próprios (Arqueiro Verde, Capuz Vermelho) ficam.
      (22, '\(couro preto\)', '(Jaqueta de couro)'),
      (23, '\(macacão branco\)', '(Macacão)'),
      (24, '\(jaqueta vermelha\)', '(Jaqueta)'),
      (25, '\(montaria couraçada dourada\)', '(Montaria Couraçada)'),
      (26, '\(grifo vermelho\)', '(Grifo)'),
      (27, '\s*\((?![^)]*(lanterna|arqueiro|capuz|ranger|viúva|caveira|gato|canário|dragão))(?![^)]*(jaqueta|macacão|montaria|grifo))[^)]*\m(azul|amarel[oa]|vermelh[oa]|verde|pret[oa]|branc[oa]|marrom|rox[oa]|rosa|dourad[oa]|pratead[oa]|laranja|cinza|pintad[oa])\M[^)]*\)', ''),
      (28, '\s+de cabelo (azul|verde|roxo)$', ''),
      (29, '\m(manto) vermelho$', '\1'),
      (30, '\m(tentáculos) roxos$', '\1'),
      (31, '\m(demônio) roxa$', '\1'),
      (32, '\m(vestido) azul$', '\1')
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

update private_api.public_catalog_name_fixes
   set name = private_api.catalog_polish_name(name, ''),
       character_name = private_api.catalog_polish_name(character_name, '')
 where name is distinct from private_api.catalog_polish_name(name, '')
    or character_name is distinct from private_api.catalog_polish_name(character_name, '');

update public.public_catalog_models m set name = name
 where private_api.catalog_polish_name(m.name, m.franchise_name) is distinct from m.name
    or private_api.catalog_polish_name(m.character_name, m.franchise_name) is distinct from m.character_name;
select public.public_catalog_rebuild();

commit;
