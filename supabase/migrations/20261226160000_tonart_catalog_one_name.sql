-- Nomes repetidos com grafias diferentes, sobras de arquivo e inglês viram um só nome em português.
begin;
set local statement_timeout = '10min';

create table if not exists private_api.catalog_name_map (old text primary key, new text not null);
alter table private_api.catalog_name_map enable row level security;
revoke all on private_api.catalog_name_map from public, anon, authenticated;

insert into private_api.catalog_name_map (old, new) values
  ('Alien Warrior', 'Guerreiro alienígena'),
  ('Arabian Warrior', 'Guerreiro árabe'),
  ('Asian Warrior', 'Guerreiro oriental'),
  ('Chaos Warrior', 'Guerreiro do Caos'),
  ('Dwarf Warrior', 'Guerreiro anão'),
  ('Dwarf Lord', 'Senhor anão'),
  ('Ghost Warrior', 'Guerreiro fantasma'),
  ('Indian Warrior', 'Guerreiro indiano'),
  ('Invisible Warrior', 'Guerreiro invisível'),
  ('Neko Warrior', 'Guerreira neko'),
  ('Northern Tribes Warrior', 'Guerreiro das tribos do norte'),
  ('Orc Warrior', 'Guerreiro orc'),
  ('Skeleton Warrior', 'Guerreiro esqueleto'),
  ('Skeleton Orc Warrior', 'Guerreiro orc esqueleto'),
  ('Skull Warrior', 'Guerreiro caveira'),
  ('Tiger Warrior', 'Guerreiro tigre'),
  ('Undead Knight', 'Cavaleiro morto-vivo'),
  ('Zombie Warrior', 'Guerreiro zumbi'),
  ('Warrior Lady', 'Guerreira'),
  ('Woman Warrior', 'Guerreira'),
  ('Barbarian King', 'Rei bárbaro'),
  ('Barbarian Queen', 'Rainha bárbara'),
  ('Elf King', 'Rei elfo'),
  ('Dragon Elf King', 'Rei elfo dos dragões'),
  ('Snake Queen', 'Rainha serpente'),
  ('Vulture Queen', 'Rainha abutre'),
  ('Winter Queen', 'Rainha do inverno'),
  ('Predator King', 'Predador rei'),
  ('Penguin King', 'Rei pinguim'),
  ('Shattered King', 'Rei despedaçado'),
  ('Jungle Queen', 'Rainha da selva'),
  ('Dark Elf', 'Elfo negro'),
  ('Dark Wizard', 'Mago das trevas'),
  ('Fire Wizard', 'Mago do fogo'),
  ('Fire Dragon', 'Dragão de fogo'),
  ('Fire Golem', 'Golem de fogo'),
  ('Dragon Girl', 'Garota dragão'),
  ('Bunny Girl', 'Coelhinha'),
  ('Goblin Girl', 'Garota goblin'),
  ('Orc Girl', 'Garota orc'),
  ('Tiefling Girl', 'Garota tiefling'),
  ('Werewolf Girl', 'Garota lobisomem'),
  ('Jungle Girl', 'Garota da selva'),
  ('Spartan Girl', 'Garota espartana'),
  ('Mushroom Girl', 'Garota cogumelo'),
  ('Snail Girl', 'Garota caracol'),
  ('Slime Girl', 'Garota slime'),
  ('Young Witch', 'Jovem bruxa'),
  ('Young Squire', 'Jovem escudeiro'),
  ('Mummified Undead King', 'Rei múmia'),
  ('Mummified Undead Queen', 'Rainha múmia'),
  ('Mummified Undead King (Montado na Serpente)', 'Rei múmia (montado na serpente)'),
  ('Master Sword', 'Master Sword (espada)'),
  ('Chain Sword', 'Espada serrilhada'),
  ('Great Sword', 'Espadão'),
  ('Cursed Sword', 'Espada amaldiçoada'),
  ('Flaming Sword', 'Espada em chamas'),
  ('Bride of Frankenstein', 'A Noiva de Frankenstein'),
  ('Creature of the Black Lagoon', 'O Monstro da Lagoa Negra'),
  ('Monstro de Frankenstein, Drácula, Wolf Man, Creature from the Black Lagoon, Invisible Man e Mummy', 'Monstros clássicos da Universal (conjunto)'),
  ('Statue of Liberty', 'Estátua da Liberdade'),
  ('Joan Of Arc', 'Joana d''Arc'),
  ('Old Luke Skywalker', 'Luke Skywalker idoso'),
  ('Young Obi-Wan Kenobi', 'Obi-Wan Kenobi jovem'),
  ('Young Jiraiya e Gamabunta', 'Jiraiya jovem e Gamabunta'),
  ('Young Orochimaru', 'Orochimaru jovem'),
  ('Young Link', 'Link criança'),
  ('Female Bowser', 'Bowser (versão feminina)'),
  ('Female Guts', 'Guts (versão feminina)'),
  ('Female Subzero', 'Sub-Zero (versão feminina)'),
  ('Female V', 'V (Feminina)'),
  ('Female Cenobite', 'Cenobita feminina'),
  ('Darth Maul Bust', 'Darth Maul'),
  ('Namor Bust', 'Namor'),
  ('Venom Bust', 'Venom'),
  ('Havok Bust', 'Destrutor'),
  ('Archangel Bust', 'Arcanjo'),
  ('Roger Bust', 'Roger'),
  ('The Crow Bust', 'O Corvo'),
  ('Top Dollar Bust', 'Top Dollar'),
  ('Vampirella Christmas Bust', 'Vampirella (Natal)'),
  ('She-Hulk Bust - Gina Carano', 'Mulher-Hulk (Gina Carano)'),
  ('Mulher-Hulk Bust - Gina Carano', 'Mulher-Hulk (Gina Carano)'),
  ('Goku (Ultra Instinto)', 'Goku Instinto Superior'),
  ('Vegeta (SSJ4)', 'Vegeta Super Saiyajin 4'),
  ('Vegito VS Super Buu Sculpture and', 'Vegetto vs Super Buu'),
  ('Vegito vs Super Buu Sculpture and', 'Vegetto vs Super Buu'),
  ('Tom e Jerry (Versões e)', 'Tom e Jerry'),
  ('Tom e Jerry (Versão)', 'Tom e Jerry'),
  ('Diorama BASE + Optimus Sculpture + Megatron', 'Optimus Prime e Megatron'),
  ('Wolverine Full Size (Fora, F-05)', 'Wolverine'),
  ('Old Man Hello There', 'Obi-Wan Kenobi idoso'),
  ('Gamora Comic Version Poster', 'Gamora (quadrinhos)'),
  ('Gamora (quadrinhos) Poster', 'Gamora (quadrinhos)'),
  ('Mantis Comic Version Poster', 'Mantis (quadrinhos)'),
  ('Mantis (quadrinhos) Poster', 'Mantis (quadrinhos)'),
  ('Sailor Venus (Titulo)', 'Sailor Venus'),
  ('Faye Valentine (Era `Faya`)', 'Faye Valentine'),
  ('Death note diorama com personagens e ryuk', 'Death Note'),
  ('Cammy - Street Fighter', 'Cammy White'),
  ('Chun-Li Takes a Break - Street Fighter', 'Chun-Li descansando'),
  ('Lara Croft - Tomb Raider', 'Lara Croft'),
  ('Iron Fist - Marvel', 'Punho de Ferro'),
  ('Luke Cage - Marvel', 'Luke Cage'),
  ('Iron Fist e Luke Cage - Marvel', 'Punho de Ferro e Luke Cage'),
  ('Diana Prince - Wonder Woman', 'Mulher-Maravilha'),
  ('Diana Prince - Mulher-Maravilha', 'Mulher-Maravilha'),
  ('Jessica Rabbit - Who Framed Roger Rabbit', 'Jessica Rabbit'),
  ('1602 Scarlet Witch Crown', 'Coroa da Feiticeira Escarlate (1602)'),
  ('1602 Feiticeira Escarlate Crown', 'Coroa da Feiticeira Escarlate (1602)'),
  ('Homem-Aranha Becoming Venom Mask', 'Máscara do Homem-Aranha virando Venom'),
  ('Spiderman Becoming Venom Mask', 'Máscara do Homem-Aranha virando Venom'),
  ('Poison Homem-Aranha Mask', 'Máscara do Homem-Aranha venenoso'),
  ('Capitão América Rivals Mask', 'Máscara do Capitão América (Marvel Rivals)'),
  ('Shuri Pantera Negra Mask', 'Máscara da Pantera Negra (Shuri)'),
  ('Coringa Mask', 'Máscara do Coringa'),
  ('WW2 Capitão América Shield', 'Escudo do Capitão América (Segunda Guerra)'),
  ('Capitão América Shield clássico', 'Escudo clássico do Capitão América'),
  ('Symbiote Homem-Aranha', 'Homem-Aranha simbionte'),
  ('Black Panther On Throne', 'Pantera Negra no trono'),
  ('Pantera Negra On Throne', 'Pantera Negra no trono'),
  ('Demolidor Woman', 'Demolidor (versão feminina)'),
  ('She Capitão América', 'Capitã América'),
  ('Scarlett - Viúva Negra Interrogation', 'Viúva Negra (interrogatório)'),
  ('Capacete de Modern Demolidor', 'Capacete moderno do Demolidor'),
  ('Capacete de Modular Homem de Ferro', 'Capacete modular do Homem de Ferro'),
  ('Capacete de Homem de Ferro Samurai', 'Capacete de samurai do Homem de Ferro'),
  ('Modular Homem de Ferro', 'Homem de Ferro modular'),
  ('Venomized Homem de Ferro', 'Homem de Ferro (Venom)'),
  ('Feiticeira Escarlate Second', 'Feiticeira Escarlate'),
  ('Lanterna Verde Ring', 'Anel do Lanterna Verde'),
  ('Comic Star-Lord Guns', 'Armas do Star-Lord (quadrinhos)'),
  ('Old Man Hulk e Surfista Prateado', 'Hulk idoso e Surfista Prateado')
  ,('The Vespa', 'Vespa')
on conflict (old) do update set new = excluded.new;

do $do$
begin
  if to_regprocedure('private_api.catalog_polish_name_base(text,text)') is null then
    alter function private_api.catalog_polish_name(text, text) rename to catalog_polish_name_base;
  end if;
end $do$;

create or replace function private_api.catalog_polish_name(p_name text, p_franchise text)
returns text language plpgsql stable set search_path = ''
as $fn$
declare
  v text := private_api.catalog_polish_name_base(p_name, p_franchise);
  r record;
  -- Nomes de herói só são traduzidos onde não há outro personagem homônimo.
  v_heroes boolean := public.public_catalog_normalize(p_franchise) in
    ('marvel', 'dc comics', 'dc-comics', 'viloes', 'dioramas & confrontos', 'dioramas-confrontos');
begin
  if v is null then return v; end if;
  for r in
    select * from (values
      -- Uma grafia só.
      (1, false, '\s+\+$', ''),
      (2, false, '\mSpider[ -]Gwen\M', 'Spider-Gwen'),
      (3, false, '\mSpider[ -]Punk\M', 'Spider-Punk'),
      (4, false, '\mAnt[ -]Man\M', 'Homem-Formiga'),
      (5, false, '\mStar[ -]Lord\M', 'Star-Lord'),
      (6, false, '\mSuper[ -]Skrull\M', 'Super-Skrull'),
      (7, false, '\mM\.?o\.?d\.?o\.?k\M\.?', 'M.O.D.O.K.'),
      (8, false, '\mJack O[’'' ]Lantern\M', 'Jack O''Lantern'),
      (9, false, '\mHulk Buster\M', 'Hulkbuster'),
      (10, false, '\mDominó\M', 'Domino'),
      -- Entre parênteses pode ser título de filme em inglês.
      (11, false, '\mDracula\M(?![^(]*\))', 'Drácula'),
      (12, false, '\mMarty Mc[Ff]ly\M', 'Marty McFly'),
      (13, false, '\mJohn Mc[Cc]lane\M', 'John McClane'),
      (14, false, '\mChun ?li\M', 'Chun-Li'),
      (15, false, '\mMegaman\M', 'Mega Man'),
      (16, false, '\mSung Jin-?[Ww]oo\M', 'Sung Jinwoo'),
      (17, false, '\mBlack[Hh]and\M', 'Blackhand'),
      (18, false, '\mTurbo ?man\M', 'Turbo Man'),
      (19, false, '\mRobocop\M', 'RoboCop'),
      (20, false, '\mBeelstarmon\M', 'BeelStarmon'),
      (21, false, '\mDigiescolhidos\M', 'DigiEscolhidos'),
      (22, false, '\mSesshōmaru\M', 'Sesshomaru'),
      (23, false, '\mGeralt de Rivia\M', 'Geralt de Rívia'),
      (24, false, 'Ibn-La.Ahad', 'Ibn-La''Ahad'),
      (25, false, '\mRa''s [Aa]l Ghul\M', 'Ra''s al Ghul'),
      (26, false, '\mMr Referee\M', 'Mr. Referee'),
      (27, false, '\mPok[eé] ?ball\M', 'Poké Ball'),
      (28, false, '\mPokedex\M', 'Pokédex'),
      (29, false, '\mAnubis\M', 'Anúbis'),
      (30, false, '\mLae''[Zz]el\M', 'Lae''zel'),
      (31, false, '\mLULU\M', 'Lulu'),
      (32, false, '\mJINX\M', 'Jinx'),
      (33, false, '\mGOL D\.', 'Gol D.'),
      (34, false, '\mDeath The Kid\M', 'Death the Kid'),
      (35, false, '\mHigh-Elf\M', 'High Elf'),
      (36, false, '\mVS\M', 'vs'),
      (37, false, '\mGohan e Cell Jr\M\.?', 'Gohan e Cell Jr.'),
      (38, false, '\(Quadrinhos\)', '(quadrinhos)'),
      (39, false, '\mDr\.? Eggman\M', 'Doutor Eggman'),
      -- Nome antes do sobrenome.
      (40, false, '\mKuchiki Byakuya\M', 'Byakuya Kuchiki'),
      (41, false, '\mKenpachi Zaraki\M', 'Zaraki Kenpachi'),
      (42, false, '\mKisuke Urahara\M', 'Urahara Kisuke'),
      (43, false, '\mRangiku Matsumoto\M', 'Matsumoto Rangiku'),
      (44, false, '\mUnohana Retsu\M', 'Retsu Unohana'),
      (45, false, '\mTomioka Giyu\M', 'Giyu Tomioka'),
      (46, false, '\mUzui Tengen\M', 'Tengen Uzui'),
      (47, false, '\mGeto Suguru\M', 'Suguru Geto'),
      (48, false, '\mGojo Satoru\M', 'Satoru Gojo'),
      (49, false, '\mSukuna Ryomen\M', 'Ryomen Sukuna'),
      (50, false, '\mShinomiya Kikoru\M', 'Kikoru Shinomiya'),
      (51, false, '\mMatoi Ryuko\M', 'Ryuko Matoi'),
      (52, false, '\mSenju Hashirama\M', 'Hashirama Senju'),
      (53, false, '\mSenju Tobirama\M', 'Tobirama Senju'),
      (54, false, '\mNamikaze Minato\M', 'Minato Namikaze'),
      (55, false, '\mAyanami Rei\M', 'Rei Ayanami'),
      (56, false, '\mHoshino Ai\M', 'Ai Hoshino'),
      -- Heróis em português.
      (60, true, '\mCaptain America\M', 'Capitão América'),
      (61, true, '\mCaptain Marvel\M', 'Capitã Marvel'),
      (62, true, '\mWonder Woman\M', 'Mulher-Maravilha'),
      (63, true, '\mBlack Widow\M', 'Viúva Negra'),
      (64, true, '\mBlack Panther\M', 'Pantera Negra'),
      (65, true, '\mDoctor Strange\M', 'Doutor Estranho'),
      (66, true, '\m(Doctor|Dr\.?) Doom\M', 'Doutor Destino'),
      (67, true, '\mShe[ -]Hulk\M', 'Mulher-Hulk'),
      (68, true, '\mSpider[ -]?Woman\M', 'Mulher-Aranha'),
      (69, true, '\mSpider[ -]?[Mm]an\M', 'Homem-Aranha'),
      (70, true, '\mIron[ -]Man\M', 'Homem de Ferro'),
      (71, true, '\mCatwoman\M', 'Mulher-Gato'),
      (72, true, '\mSilver Surfer\M', 'Surfista Prateado'),
      (73, true, '\mGhost Rider\M', 'Motoqueiro Fantasma'),
      (74, true, '\m(The )?Punisher\M', 'Justiceiro'),
      (75, true, '\mDaredevil\M', 'Demolidor'),
      (76, true, '\m(The )?Joker\M', 'Coringa'),
      (77, true, '\mGreen Lantern\M', 'Lanterna Verde'),
      (78, true, '\mScarlet Witch\M', 'Feiticeira Escarlate'),
      (79, true, '\mWinter Soldier\M', 'Soldado Invernal'),
      (80, true, '\mHawkeye\M', 'Gavião Arqueiro'),
      (81, true, '\mPoison Ivy\M', 'Hera Venenosa'),
      (82, true, '\mRed Hood\M', 'Capuz Vermelho'),
      (83, true, '\mCyclops\M', 'Ciclope'),
      (84, true, '\mWasp\M', 'Vespa'),
      (85, true, '^Zombie (.+)$', '\1 (Zumbi)'),
      (86, true, '^(.+?) Zombie$', '\1 (Zumbi)')
    ) t(n, hero, pattern, replacement) where v_heroes or not t.hero order by n
  loop
    v := regexp_replace(v, r.pattern, r.replacement, 'g');
  end loop;
  return coalesce((select new from private_api.catalog_name_map where old = v), v);
end;
$fn$;

-- Franquias repetidas ou no lugar errado.
update private_api.public_catalog_series s set moved_to = v.target
  from (values ('criacoes-originais', 'originais-do-studio'), ('ataque-de-tita', 'attack-on-titan'),
               ('the-phantom', 'fantasma'), ('fantasy', 'miniaturas-rpg')) v(slug, target)
 where s.slug = v.slug
   and exists (select 1 from private_api.public_catalog_series t where t.slug = v.target and t.moved_to is null);

do $do$
begin
  if to_regprocedure('private_api.public_catalog_organize_v2(public.public_catalog_models)') is null then
    alter function private_api.public_catalog_organize(public.public_catalog_models)
      rename to public_catalog_organize_v2;
  end if;
end $do$;

create or replace function private_api.public_catalog_organize(m public.public_catalog_models)
returns public.public_catalog_models language plpgsql stable set search_path = ''
as $fn$
declare v_type text := m.piece_type;
begin
  m := private_api.public_catalog_organize_v2(m);
  -- "Criações originais" é uma série só.
  if m.franchise_slug = 'criacoes-originais' then m.franchise_slug := 'originais-do-studio'; end if;
  -- Tirar "Bust" do nome não muda o formato já reconhecido.
  if v_type in ('busto', 'diorama') and m.piece_type = 'estatueta' then m.piece_type := v_type; end if;
  return m;
end;
$fn$;

revoke all on function private_api.catalog_polish_name(text, text),
  private_api.catalog_polish_name_base(text, text),
  private_api.public_catalog_organize(public.public_catalog_models),
  private_api.public_catalog_organize_v2(public.public_catalog_models) from public, anon, authenticated;

create temporary table catalog_name_before on commit drop as
  select id, name, character_name from public.public_catalog_models;
update public.public_catalog_models m set name = m.name
 where private_api.catalog_polish_name(m.name, m.franchise_name) is distinct from m.name
    or private_api.catalog_polish_name(m.character_name, m.franchise_name) is distinct from m.character_name
    or m.franchise_slug in ('criacoes-originais', 'ataque-de-tita', 'the-phantom', 'fantasy');
-- O nome novo fica fixo: reorganizar a peça depois não traz o antigo de volta.
insert into private_api.public_catalog_name_fixes (model_id, name, character_name)
select m.id, m.name, m.character_name
  from public.public_catalog_models m join catalog_name_before b on b.id = m.id
 where (m.name, m.character_name) is distinct from (b.name, b.character_name)
   and not exists (select 1 from public.public_catalog_overrides o where o.model_id = m.id)
on conflict (model_id) do update set name = excluded.name, character_name = excluded.character_name;
select public.public_catalog_rebuild();

commit;
