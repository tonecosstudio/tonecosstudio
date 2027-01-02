-- Três peças estavam no personagem errado (conferido pelas fotos).
begin;

create temporary table catalog_fix (
  slug text, name text, person text, franchise_slug text, franchise_name text
) on commit drop;
insert into catalog_fix values
  ('dragon-ball-freeza-planet-destroyer-estatua-cinza', 'Grand Moff Tarkin', 'Grand Moff Tarkin', 'star-wars', 'Star Wars'),
  ('dragon-ball-majin-buu-gordo-modelo-cinza', 'Veku', 'Veku', 'dragon-ball', 'Dragon Ball'),
  ('dragon-ball-majin-buu-gordo-boxeador', 'Boxeadora', 'Outros personagens', 'dragon-ball', 'Dragon Ball');

update public.public_catalog_models m
   set name = f.name, variant_name = f.name, character_name = f.person,
       franchise_slug = f.franchise_slug, franchise_name = f.franchise_name,
       category_slug = coalesce((select s.category_slug from public.public_catalog_models s
                                  where s.franchise_slug = f.franchise_slug
                                  group by s.category_slug order by count(*) desc limit 1), m.category_slug),
       category_name = coalesce((select s.category_name from public.public_catalog_models s
                                  where s.franchise_slug = f.franchise_slug
                                  group by s.category_name order by count(*) desc limit 1), m.category_name),
       tags = '[]'::jsonb,
       search_text = concat_ws(' ', f.name, f.franchise_name),
       search_normalized = public.public_catalog_normalize(concat_ws(' ', f.name, f.franchise_name, m.piece_type))
  from catalog_fix f
 where m.slug = f.slug;

select public.public_catalog_rebuild();

commit;
