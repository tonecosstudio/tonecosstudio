-- Últimos nomes técnicos do catálogo: formato repetido no nome, número de
-- arquivo e pacotes do estúdio ("Term 21", "Pack Legion").
begin;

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
begin
  m.piece_type := case
    when v_category in ('acessorios-props', 'veiculos') then 'objeto'
    when v_category = 'chibis' or v_marks ~ '\mchibi' then 'chibi'
    -- Já decidido antes: um retoque no nome não muda o formato.
    when m.piece_type in ('objeto', 'chibi') then m.piece_type
    when v_marks ~ '\mbust(o|os|)\M' then 'busto'
    when v_marks ~ '\mdiorama' then 'diorama'
    -- Já organizada antes: nem a categoria nem o nome dizem mais o formato.
    else coalesce(m.piece_type, 'estatueta') end;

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
      m.character_name := v_base;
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

insert into private_api.public_catalog_name_fixes (model_id, name, character_name) values
  ('org-2599', 'Adam Warlock', 'Adam Warlock'),
  ('org-12398', 'Anakin e Padmé', 'Anakin Skywalker'),
  ('org-7033', 'Personagem chibi', 'Personagem chibi'),
  ('org-3943', 'Alphonse Elric', 'Alphonse Elric'),
  ('org-4040', 'Bell Beast', 'Bell Beast'),
  ('org-4103', 'Derpy', 'Derpy'),
  ('mdl_a879efcd19c433d59115', 'Heimerdinger', 'Heimerdinger'),
  ('org-19397', 'Jane Doe', 'Jane Doe'),
  ('org-19404', 'Jane Doe', 'Jane Doe'),
  ('org-4012', 'Jinshi', 'Jinshi'),
  ('org-4013', 'Kirara', 'Kirara'),
  ('org-3926', 'Frieren no baú mímico', 'Frieren'),
  ('org-4097', 'Nergigante', 'Nergigante'),
  ('org-4142', 'Senshi', 'Senshi'),
  ('org-3661', 'Tank', 'Tank'),
  ('org-3958', 'Tod', 'Tod'),
  ('org-14158', 'Cammy White SF6', 'Cammy White'),
  ('org-2306', 'Cosmo', 'Cosmo'),
  ('org-12427', 'Darth Vader (O Retorno de Jedi)', 'Darth Vader'),
  ('mdl_9813b8c1eb0a33cdf7f4', 'Digiescolhidos', 'Digiescolhidos'),
  ('org-9647', 'Digimon bebês', 'Digimon bebês'),
  ('org-9600', 'Digimon bebês', 'Digimon bebês'),
  ('org-1974', 'Optimus Prime e Megatron', 'Optimus Prime'),
  ('org-882', 'Cena de Natal', 'Cena de Natal'),
  ('org-2346', 'Doom Slayer', 'Doom Slayer'),
  ('mdl_54f58525ac72af9187c3', 'Doomguy', 'Doomguy'),
  ('org-12467', 'Ewok', 'Ewok'),
  ('org-12465', 'Ewok', 'Ewok'),
  ('org-7134', 'Freddy Krueger de Vespa', 'Freddy Krueger'),
  ('org-2243', 'Gamora', 'Gamora'),
  ('mdl_03087f436ba0fb2ac272', 'Gemma', 'Gemma'),
  ('org-974', 'Goku vs Nappa', 'Goku'),
  ('org-1823', 'Hulk vs Hulkbuster', 'Hulk'),
  ('mdl_f9ddfbd1526b8898573f', 'Kratos', 'Kratos'),
  ('org-12441', 'Kylo Ren e Rey', 'Kylo Ren'),
  ('org-5065', 'Lara Croft', 'Lara Croft'),
  ('org-2627', 'Legolas vs Troll', 'Legolas'),
  ('org-6076', 'Maki Genryusai', 'Maki'),
  ('org-2285', 'Mantis', 'Mantis'),
  ('org-2157', 'Namor', 'Namor'),
  ('org-2226', 'Namor', 'Namor'),
  ('org-17753', 'Iniciais Pokémon', 'Iniciais Pokémon'),
  ('org-3983', 'Iniciais de Kanto', 'Iniciais de Kanto'),
  ('org-17699', 'Iniciais Pokémon', 'Iniciais Pokémon'),
  ('org-2300', 'Quasar', 'Quasar'),
  ('mdl_2b753e4d94e3a72b5510', 'Roronoa Zoro', 'Roronoa Zoro'),
  ('org-11394', 'Rumi, Mira e Zoey', 'Rumi, Mira e Zoey'),
  ('org-11396', 'Rumi, Mira e Zoey', 'Rumi, Mira e Zoey'),
  ('org-11397', 'Rumi, Mira e Zoey', 'Rumi, Mira e Zoey'),
  ('org-4401', 'Sakura Kinomoto', 'Sakura Kinomoto'),
  ('org-1258', 'Sakura Haruno', 'Sakura Haruno'),
  ('org-3620', 'This is Fine', 'This is Fine'),
  ('org-2212', 'Top Dollar', 'Top Dollar'),
  ('org-2211', 'Venom', 'Venom'),
  ('org-2203', 'Venom de parede', 'Venom'),
  ('org-14490', 'Wolverine', 'Wolverine'),
  ('org-12338', 'Blurrg', 'Blurrg'),
  ('org-12270', 'Rancor', 'Rancor'),
  ('org-12345', 'Wampa', 'Wampa'),
  ('mdl_7caa86c9c8b81279cede', 'Yoruichi Shihoin', 'Yoruichi Shihoin'),
  ('org-5145', 'Zatanna', 'Zatanna'),
  ('org-3592', 'WALL-E e EVE', 'WALL-E'),
  ('org-16571', 'Goku, Vegeta, Trunks, Bulma e Pan', 'Goku, Vegeta, Trunks, Bulma e Pan'),
  ('org-16562', 'Pikkon, King Kai e Grand Kai', 'Pikkon, King Kai e Grand Kai'),
  ('org-172', 'Galactus', 'Galactus'),
  ('org-209', 'Deadpool', 'Deadpool'),
  ('org-349', 'Liga da Justiça', 'Liga da Justiça'),
  ('org-14143', 'Ada Wong', 'Ada Wong'),
  ('org-14176', 'Luis Sera', 'Luis Sera'),
  ('org-16613', 'Bustos de Street Fighter V', 'Bustos de Street Fighter V'),
  ('org-16546', 'Cooler', 'Cooler'),
  ('org-9014', 'Mountain Ape', 'Mountain Ape'),
  ('org-12080', 'Bases para miniaturas', 'Bases para miniaturas'),
  ('org-1291', 'Conjunto de bustos', 'Conjunto de bustos'),
  ('org-1506', 'Conjunto de bustos', 'Conjunto de bustos'),
  ('org-15516', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-15523', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-16007', 'Conjunto de Halloween', 'Conjunto de Halloween'),
  ('org-16514', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16517', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16518', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16521', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16522', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16526', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16528', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16529', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16531', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16533', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16534', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16536', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16537', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16539', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16541', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16543', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16544', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16545', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16550', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16556', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16557', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16558', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16559', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16560', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-16561', 'Conjunto Dragon Ball', 'Conjunto Dragon Ball'),
  ('org-173', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-18114', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-18143', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-18144', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-18145', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-18152', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-18168', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-188', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-192', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-201', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-202', 'Conjunto de bustos Marvel', 'Conjunto de bustos Marvel'),
  ('org-20465', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-20739', 'Conjunto de miniaturas', 'Conjunto de miniaturas'),
  ('org-211', 'Conjunto DC', 'Conjunto DC'),
  ('org-218', 'Conjunto DC', 'Conjunto DC'),
  ('org-219', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-220', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-221', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-222', 'Conjunto DC', 'Conjunto DC'),
  ('org-223', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-224', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-225', 'Conjunto DC', 'Conjunto DC'),
  ('org-226', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-227', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-228', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-229', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-230', 'Conjunto DC', 'Conjunto DC'),
  ('org-231', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-232', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-233', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-234', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-235', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-296', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-351', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-382', 'Conjunto DC', 'Conjunto DC'),
  ('org-389', 'Conjunto Marvel', 'Conjunto Marvel'),
  ('org-4178', 'Bustos de Final Fantasy e League of Legends', 'Bustos de Final Fantasy e League of Legends'),
  ('org-420', 'Conjunto DC', 'Conjunto DC'),
  ('org-425', 'Conjunto Marvel', 'Conjunto Marvel')
on conflict (model_id) do update set name = excluded.name, character_name = excluded.character_name;

-- O mesmo personagem estava em dois cards: com e sem o sobrenome.
insert into private_api.public_catalog_character_aliases (franchise_slug, alias, character_name) values
  ('attack-on-titan', 'Eren', 'Eren Yeager'),
  ('baldur-s-gate', 'Orin the Red', 'Orin'),
  ('baldur-s-gate', 'Wyll', 'Wyll Ravengard'),
  ('bleach', 'Harribel', 'Tier Harribel'),
  ('bleach', 'Ichigo', 'Ichigo Kurosaki'),
  ('bleach', 'Yoruichi', 'Yoruichi Shihoin'),
  ('blue-archive', 'Hina', 'Hina Sorasaki'),
  ('blue-archive', 'Toki', 'Asuma Toki'),
  ('buffy-a-caca-vampiros', 'Buffy', 'Buffy Summers'),
  ('caca-fantasmas', 'Egon', 'Egon Spengler'),
  ('caca-fantasmas', 'Ray', 'Ray Stantz'),
  ('caca-fantasmas', 'Winston', 'Winston Zeddemore'),
  ('castlevania', 'Richter', 'Richter Belmont'),
  ('cyberpunk', 'Judy', 'Judy Alvarez'),
  ('cyberpunk', 'Talia', 'Talia Yang'),
  ('dandadan', 'Momo', 'Momo Ayase'),
  ('dante-s-inferno', 'Dante Alighieri', 'Dante'),
  ('dark-souls', 'Crossbreed Priscilla', 'Priscilla'),
  ('darkstalkers', 'Morrigan', 'Morrigan Aensland'),
  ('days-gone', 'Deacon', 'Deacon St. John'),
  ('dc-comics', 'A Noiva', 'Noiva'),
  ('dc-comics', 'Átomo', 'Capitão Átomo'),
  ('dc-comics', 'Batman Que Ri', 'Batman que Ri'),
  ('dr-slump', 'Arale', 'Arale Norimaki'),
  ('dungeon-meshi', 'Marcille', 'Marcille Donato'),
  ('elden-ring', 'Rainha Marika', 'Marika'),
  ('elden-ring', 'Maliketh Black Blade', 'Maliketh'),
  ('elvis-presley', 'Elvis', 'Elvis Presley'),
  ('fallout', 'Ghoul', 'The Ghoul'),
  ('fatal-fury', 'Mai', 'Mai Shiranui'),
  ('fate', 'Artoria', 'Artoria Pendragon'),
  ('final-fantasy', 'Yuffie', 'Yuffie Kisaragi'),
  ('final-fantasy', 'Aerith', 'Aerith Gainsborough'),
  ('final-fantasy', 'Clive', 'Clive Rosfield'),
  ('freezing', 'Satellizer', 'Satellizer el Bridget'),
  ('gachiakuta', 'Zanka', 'Zanka Nijiku'),
  ('gachiakuta', 'Nijiku', 'Zanka Nijiku'),
  ('guilty-gear', 'Jam', 'Jam Kuradoberi'),
  ('honkai', 'The Herta', 'Herta'),
  ('iron-maiden', 'Eddie the Head', 'Eddie'),
  ('jujutsu-kaisen', 'Toji', 'Toji Fushiguro'),
  ('laid-back-camp', 'Rin', 'Rin Shima'),
  ('mass-effect', 'Garrus', 'Garrus Vakarian'),
  ('mass-effect', 'Miranda', 'Miranda Lawson'),
  ('monstros-da-universal', 'O Lobisomem', 'Lobisomem'),
  ('my-deer-friend-nokotan', 'Shikanoko', 'Noko Shikanoko'),
  ('my-hero-academia', 'Aizawa', 'Shota Aizawa'),
  ('my-hero-academia', 'Tokoyami', 'Fumikage Tokoyami'),
  ('neon-genesis-evangelion', 'Asuka', 'Asuka Langley Soryu'),
  ('onimusha', 'Musashi', 'Miyamoto Musashi'),
  ('os-cavaleiros-do-zodiaco', 'Cid', 'El Cid'),
  ('overlord', 'Ainz', 'Ainz Ooal Gown'),
  ('overlord', 'Shalltear', 'Shalltear Bloodfallen'),
  ('overwatch', 'Cassidy', 'Cole Cassidy'),
  ('persona', 'Ann', 'Ann Takamaki'),
  ('predador', 'Machiko', 'Machiko Noguchi'),
  ('resident-evil', 'Ada', 'Ada Wong'),
  ('resident-evil', 'William', 'William Birkin'),
  ('samurai-jack', 'Jack', 'Samurai Jack'),
  ('scooby-doo', 'Daphne', 'Daphne Blake'),
  ('silent-hill', 'Shimizu', 'Hinako Shimizu'),
  ('sonic-the-hedgehog', 'Shadow', 'Shadow the Hedgehog'),
  ('soulcalibur', 'Ivy', 'Ivy Valentine'),
  ('spy-x-family', 'Anya', 'Anya Forger'),
  ('star-wars', 'Inquisidor', 'Grande Inquisidor'),
  ('stranger-things', 'Lucas', 'Lucas Sinclair'),
  ('stranger-things', 'Mike', 'Mike Wheeler'),
  ('street-fighter', 'Bison', 'M. Bison'),
  ('street-fighter', 'Laura', 'Laura Matsuda'),
  ('street-fighter', 'Sakura', 'Sakura Kasugano'),
  ('tekken', 'Jin', 'Jin Kazama'),
  ('tekken', 'Nina', 'Nina Williams'),
  ('the-king-of-fighters', 'Yuri', 'Yuri Sakazaki'),
  ('the-legend-of-zelda', 'Princesa Zelda', 'Zelda'),
  ('the-rocketeer', 'Rocketeer', 'The Rocketeer'),
  ('um-duende-em-nova-york', 'Buddy', 'Buddy the Elf'),
  ('ursinho-pooh', 'Pooh', 'Ursinho Pooh'),
  ('vikings', 'Ragnar', 'Ragnar Lothbrok'),
  ('violet-evergarden', 'Violet', 'Violet Evergarden'),
  ('vtuber', 'Saba', 'Sameko Saba'),
  ('world-of-warcraft', 'Alleria', 'Alleria Windrunner'),
  ('world-of-warcraft', 'Illidan', 'Illidan Stormrage'),
  ('world-of-warcraft', 'Tyrande', 'Tyrande Whisperwind'),
  ('world-of-warcraft', 'Valeera', 'Valeera Sanguinar'),
  ('yu-yu-hakusho', 'Yusuke', 'Yusuke Urameshi'),
  ('zenless-zone-zero', 'Alexandrina', 'Alexandrina Sebastiane'),
  ('zenless-zone-zero', 'Alice', 'Alice Thymefield'),
  ('zenless-zone-zero', 'Burnice', 'Burnice White'),
  ('zenless-zone-zero', 'Mana', 'Nekomiya Mana'),
  ('zenless-zone-zero', 'Pulchra', 'Pulchra Fellini')
on conflict (franchise_slug, alias) do update set character_name = excluded.character_name;

-- O gatilho aplica a correção; nome escolhido no painel continua valendo.
update public.public_catalog_models m set name = f.name
  from private_api.public_catalog_name_fixes f
 where f.model_id = m.id and (m.name, m.character_name) is distinct from (f.name, f.character_name);
update public.public_catalog_models m set name = m.name
  from private_api.public_catalog_character_aliases a
 where a.franchise_slug = m.franchise_slug and a.alias = m.character_name;

commit;
