-- Versões de Batman e Wolverine reconhecidas pelas fotos.
begin;

create temporary table catalog_photo_labels (slug text primary key, name text, character_name text) on commit drop;
insert into catalog_photo_labels values
  ('batman-5584', 'Batman (Série 1966)', 'Batman'),
  ('batman-5586', 'Batman (Série 1966)', 'Batman'),
  ('batman-5590', 'Batman (Série 1966)', 'Batman'),
  ('batman-batman-beyond-armadura-preta-e-vermelha', 'Batman do Futuro', 'Batman'),
  ('batman-12775', 'Batman (Flashpoint)', 'Batman'),
  ('batman-batman-armadura-pesada-com-arma', 'Batman (O Cavaleiro das Trevas)', 'Batman'),
  ('batman-1737', 'Batman (O Cavaleiro das Trevas)', 'Batman'),
  ('batman-4784', 'Batman (O Cavaleiro das Trevas)', 'Batman'),
  ('batman-7148', 'Batman (O Cavaleiro das Trevas)', 'Batman'),
  ('batman-5551', 'Batman (1989)', 'Batman'),
  ('batman-5553', 'Batman (1989)', 'Batman'),
  ('batman-19843', 'Batman (Azul e Cinza)', 'Batman'),
  ('batman-19850', 'Batman (Azul e Cinza)', 'Batman'),
  ('batman-4581', 'Batman (Azul e Cinza)', 'Batman'),
  ('batman-4890', 'Batman (Azul e Cinza)', 'Batman'),
  ('batman-4901', 'Batman (Azul e Cinza)', 'Batman'),
  ('batman-7184', 'Batman (Azul e Cinza)', 'Batman'),
  ('batman-2906', 'Máscara do Batman', 'Batman'),
  ('batman-2907', 'Máscara do Batman', 'Batman'),
  ('batman-3345', 'Máscara do Batman', 'Batman'),
  ('batman-8825', 'Máscara do Batman (Série 1966)', 'Batman'),
  ('batman-9169', 'Caneca do Batman', 'Batman'),
  ('batman-9152', 'Patinho do Batman', 'Batman'),
  ('wolverine-17865', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-17875', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('herois-individuais-wolverine-classico-neve', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('equipes-e-grupos-wolverine-azul-amarelo-diorama-dinamico', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('equipes-e-grupos-wolverine-classico-azul-amarelo-em-pe', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-11803', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-12841', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-14238', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-14457', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-17529', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-19345', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-19359', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-19904', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('wolverine-316', 'Wolverine (Amarelo e Azul)', 'Wolverine'),
  ('equipes-e-grupos-wolverine-marrom-amarelo-sobre-rocha', 'Wolverine (Uniforme Marrom)', 'Wolverine'),
  ('equipes-e-grupos-wolverine-classico-agachado-em-diorama', 'Wolverine (Uniforme Marrom)', 'Wolverine'),
  ('wolverine-2090', 'Wolverine (Uniforme Marrom)', 'Wolverine'),
  ('wolverine-2092', 'Wolverine (Uniforme Marrom)', 'Wolverine'),
  ('wolverine-11850', 'Wolverine (Logan)', 'Wolverine'),
  ('wolverine-12680', 'Wolverine (Logan)', 'Wolverine'),
  ('wolverine-12758', 'Wolverine (Logan)', 'Wolverine'),
  ('wolverine-13101', 'Wolverine (Logan)', 'Wolverine'),
  ('wolverine-13459', 'Wolverine (Logan)', 'Wolverine'),
  ('wolverine-2626', 'Wolverine (Logan)', 'Wolverine'),
  ('equipes-e-grupos-wolverine-chibi-com-visor-e-garras', 'Wolverine (Arma X)', 'Wolverine'),
  ('equipes-e-grupos-wolverine-logan-diorama-industrial-dupla-vista', 'Wolverine (Arma X)', 'Wolverine'),
  ('wolverine-7140', 'Wolverine (Arma X)', 'Wolverine'),
  ('wolverine-13402', 'Velho Logan', 'Wolverine'),
  ('wolverine-6469', 'Velho Logan', 'Wolverine'),
  ('wolverine-2484', 'Wolverine vs Fanático', 'Wolverine'),
  ('wolverine-11867', 'Wolverine vs Hulk', 'Wolverine'),
  ('wolverine-4479', 'Wolverine vs Hulk', 'Wolverine'),
  ('wolverine-12916', 'Wolverine e Deadpool', 'Wolverine'),
  ('wolverine-2084', 'Wolverine vs Dentes-de-Sabre', 'Wolverine'),
  ('wolverine-2363', 'Wolverine vs Predador', 'Wolverine'),
  ('wolverine-5083', 'X-23', 'X-23'),
  ('wolverine-9137', 'Patinho do Wolverine', 'Wolverine'),
  ('wolverine-10803', 'Wolverine zumbi', 'Wolverine'),
  ('wolverine-2295', 'Wolverine zumbi', 'Wolverine'),
  ('wolverine-2296', 'Wolverine zumbi', 'Wolverine'),
  ('wolverine-6924', 'Wolverine zumbi', 'Wolverine'),
  ('wolverine-14489', 'Wolverine', 'Wolverine');

insert into private_api.public_catalog_name_fixes (model_id, name, character_name)
select m.id, l.name, l.character_name
  from catalog_photo_labels l join public.public_catalog_models m on m.slug = l.slug
on conflict (model_id) do update set name = excluded.name, character_name = excluded.character_name;

update public.public_catalog_models set name = name
 where id in (select m.id from catalog_photo_labels l join public.public_catalog_models m on m.slug = l.slug);
select public.public_catalog_rebuild();

commit;
