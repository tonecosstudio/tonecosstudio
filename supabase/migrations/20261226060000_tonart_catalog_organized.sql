-- Catálogo organizado pela ficha de cada peça.
--
-- Aplicar depois de 20261226050000. O acervo já trazia o personagem conferido
-- (etiqueta `character`), mas a loja agrupava pelo nome do arquivo: o mesmo
-- personagem virava vários cards, em inglês e português. Agora:
--   * a ficha manda no personagem, e o nome sai limpo de termos técnicos;
--   * cada série vive em uma categoria só; chibi, busto, diorama e objeto
--     passam a ser o formato da peça;
--   * a loja lê tudo por `public_catalog_browse`.
-- As regras rodam no gatilho da tabela, então uma nova carga já entra
-- organizada; depois dela, `public_catalog_rebuild()` refaz séries e contagens.
-- Os valores de antes ficam em `private_api.public_catalog_before_organizing`.
begin;
set local statement_timeout = '180s';

create table private_api.public_catalog_before_organizing as
  select id, name, variant_name, franchise_slug, franchise_name, category_slug, category_name
    from public.public_catalog_models;
alter table private_api.public_catalog_before_organizing add primary key (id);
alter table private_api.public_catalog_before_organizing enable row level security;

alter table public.public_catalog_models
  add column character_name text not null default '',
  add column character_key text not null default '',
  add column piece_type text not null default 'estatueta'
    check (piece_type in ('estatueta', 'busto', 'diorama', 'chibi', 'objeto'));

-- ------------------------------------------------------------------- regras
-- Nome corrigido à mão, peça a peça (origem sem ficha).
create table private_api.public_catalog_name_fixes (
  model_id text primary key,
  name text not null,
  character_name text not null
);
insert into private_api.public_catalog_name_fixes (model_id, name, character_name) values
  ('mdl_00a72955776c4d5cdd0c', 'O Coisa', 'O Coisa'),
  ('mdl_00e0e51ba4e4ebb374f2', 'Gotenks vs Super Buu', 'Gotenks vs Super Buu'),
  ('mdl_00e2a361c019918aecb4', 'O Coisa', 'O Coisa'),
  ('mdl_010a1452c455d861e625', 'Kakashi Hatake', 'Kakashi Hatake'),
  ('mdl_01c15193180e089f7081', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_02572db913a5cd3ee3a4', 'Vegeta', 'Vegeta'),
  ('mdl_0314006de384c319bf99', 'Cammy White', 'Cammy White'),
  ('mdl_034637ad7b46fbbc0ea6', 'Cammy White', 'Cammy White'),
  ('mdl_040dfb883db79238b4bc', 'Magneto e Professor X', 'Magneto e Professor X'),
  ('mdl_04185481d744bb02469d', 'Jill Valentine', 'Jill Valentine'),
  ('mdl_042c29b241dbba455575', 'Tanjiro Kamado', 'Tanjiro Kamado'),
  ('mdl_0441405b8bc01e01010c', 'Professor X', 'Professor X'),
  ('mdl_04856a7efd88ac7d7075', 'Quarteto Fantástico', 'Quarteto Fantástico'),
  ('mdl_0510aa2d2710f61ec7da', 'Superman', 'Superman'),
  ('mdl_052cc60f912f9850657c', 'Senhor das Estrelas', 'Senhor das Estrelas'),
  ('mdl_0548fd10d1adfa4b92b5', 'Vegeta', 'Vegeta'),
  ('mdl_054d21369f5cd5e9ec5c', 'Ahri', 'Ahri'),
  ('mdl_058e35a1d2c210a32651', 'Velho Logan', 'Wolverine'),
  ('mdl_0655e11b354fe3f35357', 'Madara Uchiha', 'Madara Uchiha'),
  ('mdl_066edffce81f8844ce34', 'Zatanna', 'Zatanna'),
  ('mdl_073a6f5b163434db5e0e', 'Trunks e Cell', 'Trunks e Cell'),
  ('mdl_07fca114394d919e40f7', 'Lorde Voldemort', 'Lorde Voldemort'),
  ('mdl_08dd9277de9fa8a1b8b3', 'Bulma, Goku e Shenlong', 'Bulma, Goku e Shenlong'),
  ('mdl_0a384cbc5ad52e8e2d84', 'WarGreymon', 'WarGreymon'),
  ('mdl_0a45ae78a4b79c1998d7', 'Aang, Appa e Momo', 'Aang, Appa e Momo'),
  ('mdl_0a664c9c8af03190c459', 'Bobby e Uni', 'Bobby e Uni'),
  ('mdl_0ac278ad117246ae00ec', 'Goku e Freeza', 'Goku e Freeza'),
  ('mdl_0bf0e176028700a77c9e', 'Ghostface', 'Ghostface'),
  ('mdl_0c90c921dc2c20bffb47', 'Trunks e Cell', 'Trunks e Cell'),
  ('mdl_0c9cd42d049a330f24d0', 'Aquaman', 'Aquaman'),
  ('mdl_0ce952bd49444be23cf6', 'Mulher-Hulk', 'Mulher-Hulk'),
  ('mdl_0d890112a86c84371a2a', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_0da0ceca7fb314841bf8', 'Minato Namikaze', 'Minato Namikaze'),
  ('mdl_0defce48f47fe444d890', 'Evil Buu', 'Majin Buu'),
  ('mdl_0e0c19c8641cbe692be4', 'Mística', 'Mística'),
  ('mdl_0e2b3a642644b70d1e97', 'Mulher-Hulk', 'Mulher-Hulk'),
  ('mdl_0e51cc87338109afeb33', 'Gohan', 'Gohan'),
  ('mdl_0ec47f0c375a1c97845d', 'Gon Freecss adulto', 'Gon Freecss'),
  ('mdl_0fefcee5cbf3ebfbdd6c', 'Oozaru Vegeta', 'Vegeta'),
  ('mdl_11755bf778928429575e', 'Grommash Hellscream', 'Grommash Hellscream'),
  ('mdl_11f9d8a6696c13c1f996', 'X-23', 'X-23'),
  ('mdl_12390c3cd9f02832cd96', 'Seu Madruga', 'Seu Madruga'),
  ('mdl_1248b9a6ca8716b830f2', 'April O''Neil', 'April O''Neil'),
  ('mdl_124f8c345b3ba0b2fd87', 'Tanjiro Kamado', 'Tanjiro Kamado'),
  ('mdl_12958c5f11e11c3ee81e', 'Cammy White', 'Cammy White'),
  ('mdl_13e6e835e8e09f892c8c', 'Ash Williams', 'Ash Williams'),
  ('mdl_1437614263b424880110', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_146eb42294511c1cccb0', 'Change Mermaid', 'Change Mermaid'),
  ('mdl_14749bbeac1fb206f024', 'Gotenks', 'Gotenks'),
  ('mdl_152215715f34f47ef1ec', 'Denji', 'Denji'),
  ('mdl_155da66235606c0f8d15', 'Lunch', 'Lunch'),
  ('mdl_15fa575db70c304ed37b', 'Tartarugas Ninja', 'Tartarugas Ninja'),
  ('mdl_16456c85d9bcbeee711a', 'Professor X', 'Professor X'),
  ('mdl_16630e131a6806704e95', 'Arthas Menethil', 'Arthas Menethil'),
  ('mdl_16919b02c3d3edb9fb8f', 'Manopla do Homem de Ferro', 'Manopla do Homem de Ferro'),
  ('mdl_16a36685342fef485d83', 'Joel, Ellie e Infectado', 'Joel, Ellie e Infectado'),
  ('mdl_171a69998ce8941af0db', 'Pinhead', 'Pinhead'),
  ('mdl_175e7bee8c49d5ba575d', 'Superman', 'Superman'),
  ('mdl_177f4a150a8371eb3fbf', 'Goku', 'Goku'),
  ('mdl_1780890647ed9402ce3f', 'Arthas Menethil', 'Arthas Menethil'),
  ('mdl_179d7c787357b4980b85', 'Juri Han', 'Juri Han'),
  ('mdl_17ca78bf5293ff5c98a0', 'Inosuke Hashibira', 'Inosuke Hashibira'),
  ('mdl_184ca4e4dd79b7293a9a', 'Trunks do Futuro', 'Trunks'),
  ('mdl_1886cbbbd122229d6e09', 'Androide 18 e Vegeta', 'Androide 18 e Vegeta'),
  ('mdl_1892bc682cd0eb73d858', 'Solomon Grundy', 'Solomon Grundy'),
  ('mdl_190472a6e212eae4d631', 'Juri Han', 'Juri Han'),
  ('mdl_195f9b05cc06f5020d8b', 'Vegeta', 'Vegeta'),
  ('mdl_19ecc55f841e0c54858a', 'Tora', 'Tora'),
  ('mdl_1a575b0f98fd6070b11d', 'Homem-Aranha e Simbionte', 'Homem-Aranha e Simbionte'),
  ('mdl_1ac6f9f83f480f7d91f8', 'Exterminador', 'Exterminador'),
  ('mdl_1b2cbcc29452aa884ca2', 'Goku', 'Goku'),
  ('mdl_1b71a890ad9bab053b01', 'Gavião Negro', 'Gavião Negro'),
  ('mdl_1ba828c3cf1907c9df0e', 'Asuka Langley', 'Asuka Langley'),
  ('mdl_1c7c6953a28c926d118d', 'Trunks', 'Trunks'),
  ('mdl_1cff0854e1176e48117b', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_1d55644779795b4c59d6', 'Leon S. Kennedy', 'Leon S. Kennedy'),
  ('mdl_1da97ede704e2c7915c1', 'Isaac Clarke', 'Isaac Clarke'),
  ('mdl_1dd6d0c1a623ec109a58', 'Omegamon, Tai e Matt', 'Omegamon, Tai e Matt'),
  ('mdl_1e352ab1154f8821cc1d', 'Goku', 'Goku'),
  ('mdl_1e648a5cef0efe1e85b1', 'TK e Patamon', 'TK e Patamon'),
  ('mdl_1e87092eaf5a2505e87f', 'Vegeta', 'Vegeta'),
  ('mdl_1ea4c594b90bc53fb2eb', 'Shazam', 'Shazam'),
  ('mdl_1fad1f7b7c2ad892e020', 'Nathan Drake', 'Nathan Drake'),
  ('mdl_201cc4850448d1555b53', 'Golden Oozaru', 'Golden Oozaru'),
  ('mdl_202ebe75a07b8ab2ec13', 'Han Solo', 'Han Solo'),
  ('mdl_20fc39851cdcad6e46e9', 'Monkey D. Luffy', 'Monkey D. Luffy'),
  ('mdl_210ee8675af5cd7d1eac', 'A Múmia', 'A Múmia'),
  ('mdl_21d446f336a06ad1bddb', 'Flash vs Flash Reverso', 'Flash vs Flash Reverso'),
  ('mdl_21f45face0075f5e6eb1', 'Vegeta', 'Vegeta'),
  ('mdl_2237e89e7a0752b47a53', 'Arqueiro Verde', 'Arqueiro Verde'),
  ('mdl_2244c0b3c8f8ff1fb2fa', 'Ômega Vermelho', 'Ômega Vermelho'),
  ('mdl_224e0bb2dafc57f921ee', 'Tifa Lockhart', 'Tifa Lockhart'),
  ('mdl_22d49d1d41d790467665', 'Broly e Vegito', 'Broly e Vegito'),
  ('mdl_231f0c08a73861d8f0bb', 'O Coisa', 'O Coisa'),
  ('mdl_2420e5e6930c77e91803', 'Capitã Marvel', 'Capitã Marvel'),
  ('mdl_25568b43286fcee3322e', 'Alan Wake', 'Alan Wake'),
  ('mdl_25fa341a1057bffe1f26', 'Spider-Gwen', 'Spider-Gwen'),
  ('mdl_2695856f9852811d643d', 'Monkey D. Luffy', 'Monkey D. Luffy'),
  ('mdl_272f18274731e142ad75', 'Dentes-de-Sabre', 'Dentes-de-Sabre'),
  ('mdl_2796214bc4da505aa613', 'Shazam', 'Shazam'),
  ('mdl_27c9132c0b1fbf8766e8', 'Aquaman', 'Aquaman'),
  ('mdl_27d95e853612b8c5d434', 'Juri Han', 'Juri Han'),
  ('mdl_27e7dc87605bf9278fe9', 'Ezio Auditore', 'Ezio Auditore'),
  ('mdl_2846e5d9cbbd30abb8e9', 'Hulk vs Fanático', 'Hulk vs Fanático'),
  ('mdl_2858d55b06e8416fd785', 'Mulher-Aranha', 'Mulher-Aranha'),
  ('mdl_28ad6971f93451dec7f0', 'Goku', 'Goku'),
  ('mdl_2906fe1a2131348e0796', 'Giyu Tomioka', 'Giyu Tomioka'),
  ('mdl_293b0dd0f653f220cf00', 'Fanático', 'Fanático'),
  ('mdl_2b0dd343e5aee8e40f51', 'Change Griffon', 'Change Griffon'),
  ('mdl_2b77f917dad6585fd43d', 'Super Buu', 'Majin Buu'),
  ('mdl_2be4b2c7d78121c578ee', 'Arthas e Thrall', 'Arthas e Thrall'),
  ('mdl_2d45ce9ce7bbe5d49245', 'Gohan e Majin Buu', 'Gohan e Majin Buu'),
  ('mdl_2de3cc68b34dfe13af99', 'Aquaman', 'Aquaman'),
  ('mdl_2e6ef5f6fff22b8108cf', 'Olívia Palito', 'Olívia Palito'),
  ('mdl_2e747c74f2c2f3d2fa58', 'Pinhead', 'Pinhead'),
  ('mdl_2e7af7ab620772895384', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_2ea71715b2e55ef06989', 'Mãozinha', 'Mãozinha'),
  ('mdl_2fb4731f218c63e0b2c7', 'Dentes-de-Sabre', 'Dentes-de-Sabre'),
  ('mdl_308e422e14a0f41fe95f', 'Tifa Lockhart', 'Tifa Lockhart'),
  ('mdl_30b2fb06bf1a1c195183', 'Vegeta', 'Vegeta'),
  ('mdl_311d57cb311dee4dbbac', 'Caçador de Marte', 'Caçador de Marte'),
  ('mdl_314179821e3924f3e599', 'Ichigo Kurosaki', 'Ichigo Kurosaki'),
  ('mdl_3232944564828b763961', 'Superman', 'Superman'),
  ('mdl_3258ddc2f21ee28df674', 'Superman', 'Superman'),
  ('mdl_3357ff210972827aaa62', 'Rick e Morty', 'Rick e Morty'),
  ('mdl_338c112ede74271e6aaa', 'Goku criança', 'Goku'),
  ('mdl_33988ac9f05dcb4f2e04', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_33c0a632842ff82b3b98', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_33c4168fad84b5508cb1', 'Denji e Pochita', 'Denji e Pochita'),
  ('mdl_340885b8074e795a4b24', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_34c99cf1a6231db789bc', 'Madara Uchiha', 'Madara Uchiha'),
  ('mdl_34f4378d126f52cb8a2b', 'Hector Salamanca', 'Hector Salamanca'),
  ('mdl_35d9b756ce015ab48995', 'Aquaman', 'Aquaman'),
  ('mdl_3630726a42ea0e69598d', 'Superman', 'Superman'),
  ('mdl_36d6580880ae937976e9', 'Marty McFly', 'Marty McFly'),
  ('mdl_3758b64d6967aaa0ccf0', 'Dentes-de-Sabre', 'Dentes-de-Sabre'),
  ('mdl_376e9f09132984839333', 'Minato Namikaze', 'Minato Namikaze'),
  ('mdl_382b0dc138d0693eb0e7', 'Kid Buu', 'Majin Buu'),
  ('mdl_3830d2329b8276ce6540', 'Gavião Negro', 'Gavião Negro'),
  ('mdl_3838eb522ccc296ec2cb', 'Mestre dos Magos', 'Mestre dos Magos'),
  ('mdl_38f781588797a72ada76', 'Sniper Wolf', 'Sniper Wolf'),
  ('mdl_391c8d41819ef4162e63', 'Kari e Tailmon', 'Kari e Tailmon'),
  ('mdl_3a117c9c9b9ee9487e9d', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_3ad73148aecd209b6738', 'Sesshoumaru', 'Sesshoumaru'),
  ('mdl_3b48dd7eb658d6bac85b', 'Jaspion', 'Jaspion'),
  ('mdl_3b60bfc805fcbf3510d0', 'Liga da Justiça', 'Liga da Justiça'),
  ('mdl_3b6ddb5fe7e7b645d0a3', 'Fanático', 'Fanático'),
  ('mdl_3be1d9394b068e9103e2', 'Fada Divina', 'Fada Divina'),
  ('mdl_3c5a9b34ae4c658d3e90', 'Gohan e Shenlong', 'Gohan e Shenlong'),
  ('mdl_3cbf3e946dfb7e851f86', 'Batman e Coringa', 'Batman e Coringa'),
  ('mdl_3d6b3aa1e23e385fae9f', 'Ghostface', 'Ghostface'),
  ('mdl_3df1f6cf8c7b0a2394e4', 'Goku', 'Goku'),
  ('mdl_3e008c5244f082d36bcf', 'Ochaco Uraraka', 'Ochaco Uraraka'),
  ('mdl_3ec2dd9221c4382caca6', 'Shazam', 'Shazam'),
  ('mdl_3f2b1de11f1b9446df7a', 'Snake Eyes', 'Snake Eyes'),
  ('mdl_3f78e4863ec40e6a9fd0', 'Príncipe da Pérsia', 'Príncipe da Pérsia'),
  ('mdl_4086232c763015129694', 'Crash Bandicoot', 'Crash Bandicoot'),
  ('mdl_409cbc6d2ded2b153979', 'Mulher-Aranha', 'Mulher-Aranha'),
  ('mdl_40bfb147d0f94ae1b122', 'Demetrian Titus', 'Demetrian Titus'),
  ('mdl_40d664154c3edeaa7d3f', 'Alita', 'Alita'),
  ('mdl_42d5fb8c42c611e57e95', 'Maligna', 'Maligna'),
  ('mdl_42e8a9b2a0389f999b94', 'Feiticeira Escarlate', 'Feiticeira Escarlate'),
  ('mdl_431b383a4a278e702dee', 'Goku', 'Goku'),
  ('mdl_435c48d6ccf537e20299', 'Senhor das Estrelas', 'Senhor das Estrelas'),
  ('mdl_43abc38325ad6398f130', 'Superman', 'Superman'),
  ('mdl_43e006bea8205d982e0b', 'Goku e Shenlong', 'Goku e Shenlong'),
  ('mdl_43eb4967ec1f10c2c555', 'Doom Slayer', 'Doom Slayer'),
  ('mdl_4404dc11e00fae66d60c', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_449b9fc707f20180450e', 'Doraemon', 'Doraemon'),
  ('mdl_44ee1465446e0754159c', 'Ômega Vermelho', 'Ômega Vermelho'),
  ('mdl_4599a7e74b0a024dafd4', 'Hulk Vermelho', 'Hulk Vermelho'),
  ('mdl_45d3d7d0a898176d3bb3', 'Cammy White', 'Cammy White'),
  ('mdl_45f83859097ac14eebc5', 'Aki Hayakawa e Fox Devil', 'Aki Hayakawa e Fox Devil'),
  ('mdl_46c3b1700622e12c764b', 'Goku vs Majin Buu', 'Goku vs Majin Buu'),
  ('mdl_46c56e734de37f452c3c', 'Batman vs Homem de Ferro', 'Batman vs Homem de Ferro'),
  ('mdl_46ffc741a760e20a031e', 'Dean e Sam Winchester', 'Dean e Sam Winchester'),
  ('mdl_492778f14427f5b13e48', 'Lanterna Verde', 'Lanterna Verde'),
  ('mdl_49571a7f24f07c435a63', 'Turbo Man', 'Turbo Man'),
  ('mdl_49680f407ad8620303f8', 'Gohan', 'Gohan'),
  ('mdl_4975c48cfe185919550d', 'Bob Esponja', 'Bob Esponja'),
  ('mdl_4a30f60ad77e6641899a', 'Justiceiro e Wolverine', 'Justiceiro e Wolverine'),
  ('mdl_4ad341de6fe9362ef923', 'Elvis Presley', 'Elvis Presley'),
  ('mdl_4b49b9f65ccc3b7d874c', 'Kakashi e Naruto', 'Kakashi e Naruto'),
  ('mdl_4bbb29caf6f52da1ac42', 'Mentor', 'Mentor'),
  ('mdl_4bbe73d3bbe0c21a14b8', 'Vegeta vs Androide 19', 'Vegeta vs Androide 19'),
  ('mdl_4bfe985a32d45fe37d40', 'Goku', 'Goku'),
  ('mdl_4c03221d673c6431ce5f', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_4c4be811900b5c76fdec', 'Kid Buu', 'Majin Buu'),
  ('mdl_4c62133f60ff9ad97a80', 'Gavião Negro', 'Gavião Negro'),
  ('mdl_4cd6508e75edbda26f62', 'Hulk Vermelho', 'Hulk Vermelho'),
  ('mdl_4d7851b00a21937c9e0f', 'Lanterna Verde', 'Lanterna Verde'),
  ('mdl_4de3bc9a48ed3aeb1cf2', 'Giyu Tomioka', 'Giyu Tomioka'),
  ('mdl_4f7972d53b3b06439010', 'Poderosa Thor', 'Poderosa Thor'),
  ('mdl_4fd752c43aad0b0c34f1', 'Akainu, Kizaru e Aokiji', 'Akainu, Kizaru e Aokiji'),
  ('mdl_501237d0dcec93d1de23', 'Capitã Marvel', 'Capitã Marvel'),
  ('mdl_509d3d9b8995ffe1c55d', 'Mulher-Aranha', 'Mulher-Aranha'),
  ('mdl_5143bfda26aebc7a9649', 'Mulher-Hulk e Demolidor', 'Mulher-Hulk e Demolidor'),
  ('mdl_5144cd47ca1f542e59c3', 'Mulher-Hulk', 'Mulher-Hulk'),
  ('mdl_51eb7e4198da579ea17c', 'Hashirama Senju', 'Hashirama Senju'),
  ('mdl_526ad61e3ce855c3dc0b', 'Coringa e Arlequina', 'Coringa e Arlequina'),
  ('mdl_52f7f817203151c6157a', 'Leia Organa', 'Leia Organa'),
  ('mdl_52fbd5e0d6d154127b8e', 'Cammy White', 'Cammy White'),
  ('mdl_534354407b3e8046db13', 'Tartarugas Ninja', 'Tartarugas Ninja'),
  ('mdl_5375685a1f131282880a', 'Cammy White', 'Cammy White'),
  ('mdl_53c212553f37b30a5a3d', 'Ronnie Coleman', 'Ronnie Coleman'),
  ('mdl_540b45a077abf5eb808a', 'Lanterna Verde', 'Lanterna Verde'),
  ('mdl_54395aa8bcb2a692c5c3', 'O Fantasma da Ópera', 'O Fantasma da Ópera'),
  ('mdl_547204987c166ee37497', 'Goku, Vegeta e Majin Buu', 'Goku, Vegeta e Majin Buu'),
  ('mdl_54cc5555f7c2ddcbc22b', 'Raymond Reddington', 'Raymond Reddington'),
  ('mdl_556eb2ad43fdf5ab1310', 'Super Buu', 'Majin Buu'),
  ('mdl_55de40f0aa704bee01d0', 'Change Phoenix', 'Change Phoenix'),
  ('mdl_562c8178d3e237ca6b0e', 'Super Buu', 'Majin Buu'),
  ('mdl_5691b5554cd766b8398a', 'Goku', 'Goku'),
  ('mdl_56d83b8ac6c279796f65', 'Nezuko Kamado', 'Nezuko Kamado'),
  ('mdl_5701d7aee36e60e27503', 'Homer e Bart', 'Homer e Bart'),
  ('mdl_578841c5d69b942bcd95', 'Sasuke Uchiha', 'Sasuke Uchiha'),
  ('mdl_57cb395bc235ed7218e5', 'Red Pikachu Charizard', 'Red Pikachu Charizard'),
  ('mdl_57edc734bb10de985384', 'Vegeta', 'Vegeta'),
  ('mdl_582f6488c9e58ed3231d', 'Power Ranger Vermelho', 'Power Ranger Vermelho'),
  ('mdl_587e5e7ec50f747fffd4', 'Hulk vs Wolverine', 'Hulk vs Wolverine'),
  ('mdl_5922f4303ebbad62953c', 'Capitã Marvel', 'Capitã Marvel'),
  ('mdl_5932336430e4014d7a2c', 'Tartarugas Ninja', 'Tartarugas Ninja'),
  ('mdl_5934cacaac14708ae38b', 'Rocky Balboa', 'Rocky Balboa'),
  ('mdl_597b695ca1a08e686930', 'Mulher-Hulk', 'Mulher-Hulk'),
  ('mdl_5a3d3250ca5ef3db0439', 'Lunch', 'Lunch'),
  ('mdl_5a533a6c2b689d1dfef0', 'Seto Kaiba e Dragão Branco de Olhos Azuis', 'Seto Kaiba e Dragão Branco de Olhos Azuis'),
  ('mdl_5ad6a45496b87db68e51', 'Cowboy Bebop', 'Cowboy Bebop'),
  ('mdl_5b937be2e8bd9d67fd17', 'Goku criança', 'Goku'),
  ('mdl_5be10a5030ba6fba1f8d', 'Superman', 'Superman'),
  ('mdl_5c2e89d7f975e797994e', 'Mulher-Gavião', 'Mulher-Gavião'),
  ('mdl_5c3065a90e33e340adab', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_5cae9c12746eb1e27e94', 'Mario e Yoshi', 'Mario e Yoshi'),
  ('mdl_5cb116fcc235aeaad15e', 'Goku vs Kid Buu', 'Goku vs Kid Buu'),
  ('mdl_5ceb96c9043f67a15d39', 'Trunks do Futuro', 'Trunks'),
  ('mdl_5cfcfdd2b3aed2780da3', 'Trunks e Cell', 'Trunks e Cell'),
  ('mdl_5d16747894856074a1bc', 'Homem-Aranha vs Rino', 'Homem-Aranha vs Rino'),
  ('mdl_5d62b9a3c63e03ff6c42', 'Capitã Marvel', 'Capitã Marvel'),
  ('mdl_5da50115983333378ef1', 'Ichigo Kurosaki', 'Ichigo Kurosaki'),
  ('mdl_5e0b1892b393fe648e51', 'Tifa Lockhart', 'Tifa Lockhart'),
  ('mdl_5f5953cbdc3a39536df3', 'Duckpool', 'Deadpool'),
  ('mdl_5fcaa41f7999df7e5a24', 'Denji e Makima', 'Denji e Makima'),
  ('mdl_60d6adc77461a015ebef', 'Pantera Negra x Killmonger', 'Pantera Negra x Killmonger'),
  ('mdl_6121865bdef26b48d37f', 'Dentes-de-Sabre', 'Dentes-de-Sabre'),
  ('mdl_61a2d41e92e84d2d84e9', 'Itachi Uchiha', 'Itachi Uchiha'),
  ('mdl_61bc1af9e3362990ee21', 'Freddy Krueger', 'Freddy Krueger'),
  ('mdl_620317262af78de3adf7', 'Lanterna Verde', 'Lanterna Verde'),
  ('mdl_623dc4905154f8586d86', 'Gohan, Androide 17 e Androide 18', 'Gohan, Androide 17 e Androide 18'),
  ('mdl_632946b761e0f649b9d0', 'Gambit e Vampira', 'Gambit e Vampira'),
  ('mdl_63fefad353aacafe2b1b', 'Fanático', 'Fanático'),
  ('mdl_6419af31f04fba82ab98', 'Pennywise', 'Pennywise'),
  ('mdl_6447a08d83d0d545702c', 'Coola', 'Coola'),
  ('mdl_6490416da0592b5a2df7', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_66373b3463bc6f48f388', 'Gotenks', 'Gotenks'),
  ('mdl_66bbea10d4ca6720dcf4', 'Lobo', 'Lobo'),
  ('mdl_673ada9d26c979c8f34e', 'Sung Jinwoo vs Igris', 'Sung Jinwoo vs Igris'),
  ('mdl_674df31809fb52f1b4df', 'Superman', 'Superman'),
  ('mdl_679b410797af73078131', 'Goku', 'Goku'),
  ('mdl_682d0f308732a9987af1', 'The Batman', 'Batman'),
  ('mdl_6920cfae042a52d6cfd7', 'Barret Wallace', 'Barret Wallace'),
  ('mdl_69757d97b1afb89fe191', 'Superman', 'Superman'),
  ('mdl_697e381c778bd50b6c7d', 'Arthas Menethil', 'Arthas Menethil'),
  ('mdl_6987735a5f77627d331c', 'Lobo', 'Lobo'),
  ('mdl_69d20e94e29c85914553', 'Dentes-de-Sabre', 'Dentes-de-Sabre'),
  ('mdl_6a07db116671a7328146', 'Lanterna Verde', 'Lanterna Verde'),
  ('mdl_6ab911e0897291b8db94', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_6b0d08dbd1f7c906c701', 'Homer Simpson', 'Homer Simpson'),
  ('mdl_6b25d42324e7d62c2e0c', 'Fanático', 'Fanático'),
  ('mdl_6b5286ac59c1b9737a97', 'Super Buu', 'Majin Buu'),
  ('mdl_6b7f660cb8cb0539276c', 'Ghostface', 'Ghostface'),
  ('mdl_6c0dc6a1a2eec740ddbe', 'Alita', 'Alita'),
  ('mdl_6cdf79e1a0c624e29091', 'Wolverine vs Hulk', 'Wolverine vs Hulk'),
  ('mdl_6daa9172280fb2add358', 'Goku criança', 'Goku'),
  ('mdl_6dcec9f6e77013ebeffc', 'Shazam', 'Shazam'),
  ('mdl_6ea471e2f0e1f8b0f0b9', 'Darth Vader', 'Darth Vader'),
  ('mdl_6eed70fbdc5391419d94', 'Trunks', 'Trunks'),
  ('mdl_6f2055604a9114497064', 'Adão Negro', 'Adão Negro'),
  ('mdl_6f417b1ddd3a65c01796', 'Hulk vs Homem-Aranha', 'Hulk vs Homem-Aranha'),
  ('mdl_6fd66043044e74bfd734', 'George Taylor', 'George Taylor'),
  ('mdl_6fdccac9130cfb92042d', 'Gohan', 'Gohan'),
  ('mdl_71006239cabad9617e4c', 'E. Honda', 'E. Honda'),
  ('mdl_71bd49ab4466775b6389', 'Homem-Aranha vs Doutor Octopus', 'Homem-Aranha vs Doutor Octopus'),
  ('mdl_72624580356aefc859dd', 'Vegeta', 'Vegeta'),
  ('mdl_72bb0dd684d04379ec3b', 'D.Va', 'D.Va'),
  ('mdl_741194e11ceb92afb5ca', 'Vegeta', 'Vegeta'),
  ('mdl_741c4e8b8034f6f83d37', 'Superman', 'Superman'),
  ('mdl_742881ac3fc2026bf2c9', 'Jinx', 'Jinx'),
  ('mdl_748d7e7df8fc6c22115d', 'Zeca Urubu', 'Zeca Urubu'),
  ('mdl_750078ef3ccf4d2ad291', 'Super Buu', 'Majin Buu'),
  ('mdl_75097ed260e1870ca102', 'Katsuki Bakugo', 'Katsuki Bakugo'),
  ('mdl_755b6b252b7f1173ecdd', 'Wolverine vs Capitão América', 'Wolverine vs Capitão América'),
  ('mdl_7607c1117961570356c5', 'Supergirl', 'Supergirl'),
  ('mdl_76393987b2fff53ced67', 'Female V', 'Female V'),
  ('mdl_773b37124ad559b23b29', 'Vegeta', 'Vegeta'),
  ('mdl_7743540017babfa1685b', 'Varian Wrynn', 'Varian Wrynn'),
  ('mdl_7750a95a403d293cba4e', 'Mulher-Hulk', 'Mulher-Hulk'),
  ('mdl_7776f83ec5b1e3a1c764', 'Poderosa Thor', 'Poderosa Thor'),
  ('mdl_786d59f9145a38d8f51f', 'El Emperador', 'El Emperador'),
  ('mdl_789a8bec92c3c77dde4c', 'Sherry Birkin', 'Sherry Birkin'),
  ('mdl_789beecc2f6d021e2571', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_78b7d799c772852461d2', 'Mulher-Hulk', 'Mulher-Hulk'),
  ('mdl_78fc13707479aa1eb4ff', 'Groot e Rocket Raccoon', 'Groot e Rocket Raccoon'),
  ('mdl_790f13a0b1302ca82036', 'Jaina Proudmoore', 'Jaina Proudmoore'),
  ('mdl_794b70f6834ae9155462', 'Pantera Negra e Namor', 'Pantera Negra e Namor'),
  ('mdl_7979f46c6c76dbb744d1', 'Lobo', 'Lobo'),
  ('mdl_79d490433929690edd62', 'Gohan e Cell Jr', 'Gohan e Cell Jr'),
  ('mdl_7a26a1159c5145b3227f', 'O Lobisomem', 'O Lobisomem'),
  ('mdl_7a5668fff0e4261004f6', 'Kakashi Hatake', 'Kakashi Hatake'),
  ('mdl_7a5d3d0ff0cc7b64f38e', 'Goku e Piccolo', 'Goku e Piccolo'),
  ('mdl_7a67e16cbe4747947138', 'Superman', 'Superman'),
  ('mdl_7a76209648c8163ddc08', 'Superman', 'Superman'),
  ('mdl_7aa4a0eb5625357391c4', 'Wyll Ravengard', 'Wyll Ravengard'),
  ('mdl_7abf262024c4d36167aa', 'Monkey D. Luffy', 'Monkey D. Luffy'),
  ('mdl_7bca641a9af2f8063853', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_7c42c2ed04b5d8886b79', 'Gale e Tara', 'Gale e Tara'),
  ('mdl_7cbe10bd46207d837db0', 'Planeta Hulk', 'Hulk'),
  ('mdl_7d0a9cf0404aee62267f', 'Goku criança', 'Goku'),
  ('mdl_7d649ebba9d029adc46d', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_7d67f172b46e60111987', 'Flash vs Tubarão-Rei', 'Flash vs Tubarão-Rei'),
  ('mdl_7ea20ace37b70ec05bc1', 'Gotenks', 'Gotenks'),
  ('mdl_7f1f9e78b1ef92ecfb1e', 'Cloud Strife e Tifa', 'Cloud Strife e Tifa'),
  ('mdl_7fc8c7c8970219cddae7', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_7fdf2a485f9185f336b1', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_7feb9a9769dadbe64ff1', 'Ranma e Akane', 'Ranma e Akane'),
  ('mdl_800de14d2668094dd6f4', 'Daemon Targaryen', 'Daemon Targaryen'),
  ('mdl_8038c623f5778639dd0c', 'Rick Deckard', 'Rick Deckard'),
  ('mdl_807933696c258df5a20b', 'Trunks do Futuro', 'Trunks'),
  ('mdl_809e937a8bf00bcf074b', 'Dentes-de-Sabre', 'Dentes-de-Sabre'),
  ('mdl_80a711c542844c46dc55', 'Hank Schrader', 'Hank Schrader'),
  ('mdl_80b3e2866d3c73914013', 'Remus Lupin', 'Remus Lupin'),
  ('mdl_8105ddd64a99ddb386e2', 'Trunks e Cell', 'Trunks e Cell'),
  ('mdl_8127f939de8da8a9f5a7', 'Superman', 'Superman'),
  ('mdl_815f83c72a409a8a90ee', 'Hulk', 'Hulk'),
  ('mdl_82695e7e8610c47788e1', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_828b84582b511805a1f1', 'Goku', 'Goku'),
  ('mdl_82e74d59975b638dfc43', 'Goku e Shenlong', 'Goku e Shenlong'),
  ('mdl_8363774e5e2987d32cb3', 'Turbo Granny Cat', 'Turbo Granny Cat'),
  ('mdl_836b6256abdf9f406a91', 'Nezuko Kamado', 'Nezuko Kamado'),
  ('mdl_83ee5a2cedb05dfc3536', 'Baby Groot', 'Groot'),
  ('mdl_840a3b7da560980b0bc1', 'Goku e Freeza', 'Goku e Freeza'),
  ('mdl_84295a86e6a4a49c52e3', 'AT-ST', 'AT-ST'),
  ('mdl_84c84f9efee44e225693', 'Fanático', 'Fanático'),
  ('mdl_84dc576fc2a50d2acdbf', 'Cammy White', 'Cammy White'),
  ('mdl_857dab29504ac9cdf2d1', 'Seu Barriga', 'Seu Barriga'),
  ('mdl_85bcf0a7554bc0706088', 'Vegeta', 'Vegeta'),
  ('mdl_85dd86d98d0571dcd402', 'Kid Buu', 'Majin Buu'),
  ('mdl_86425f2eeca770f7ae0d', 'Flash', 'Flash'),
  ('mdl_86e044283659bf6962aa', 'Wolverine cowboy', 'Wolverine'),
  ('mdl_86e8fdf9507f471e4913', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_870c07aaf9fc0a01eda1', 'Hagrid e Harry Potter', 'Hagrid e Harry Potter'),
  ('mdl_87621409eb4d83dc4759', 'Superman', 'Superman'),
  ('mdl_87901dd5eac26722ad75', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_880bd39f425aece60e8e', 'Super Buu', 'Majin Buu'),
  ('mdl_8949df365a5973bfe0cf', 'Rick e Morty', 'Rick e Morty'),
  ('mdl_895af7cb1a8806e73781', 'Samus Aran', 'Samus Aran'),
  ('mdl_89706a36bcb59491981c', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_8a20ba3fad85ae37f2af', 'Denji', 'Denji'),
  ('mdl_8c0b39b532ef672eeb6e', 'Marcus Fenix', 'Marcus Fenix'),
  ('mdl_8c20c76e485df02645cb', 'Vegeta', 'Vegeta'),
  ('mdl_8c36271633a65f5e3909', 'Jill Valentine', 'Jill Valentine'),
  ('mdl_8c4199afc9d9eaf492d8', 'Squall Leonhart', 'Squall Leonhart'),
  ('mdl_8d45262ba3bc73d20230', 'Oozaru Vegeta', 'Vegeta'),
  ('mdl_8e37c4a382f1276487cf', 'Goku e Shenlong', 'Goku e Shenlong'),
  ('mdl_8f13497f16e86373b5a1', 'Goku e Freeza', 'Goku e Freeza'),
  ('mdl_8f4991913914569fcfb9', 'Mike Ehrmantraut', 'Mike Ehrmantraut'),
  ('mdl_8f638966de2b751e1570', 'Luke Skywalker', 'Luke Skywalker'),
  ('mdl_8fbfe4833b4615c84dbe', 'Predador', 'Predador'),
  ('mdl_8ff39dd02da6d51b5ca6', 'Earthworm Jim', 'Earthworm Jim'),
  ('mdl_90094e8009ece89e78fa', 'Jean-Claude Van Damme', 'Jean-Claude Van Damme'),
  ('mdl_900c0be53383d1e66197', 'Davis e Veemon', 'Davis e Veemon'),
  ('mdl_900d81da227f5808cc67', 'Silver Wolf', 'Silver Wolf'),
  ('mdl_90f9addd39e4d257f5d1', 'Kid Buu', 'Majin Buu'),
  ('mdl_91315c2c13f74afd4cc5', 'Rocky Balboa', 'Rocky Balboa'),
  ('mdl_91a15cde449664cad9bf', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_921e0f28a5ff9496a9fe', 'Predador', 'Predador'),
  ('mdl_929b5e0e7a8adbdb372f', 'Cell, Kid Buu e Freeza', 'Cell, Kid Buu e Freeza'),
  ('mdl_92f4f0cc0df0f81d77cc', 'Q-Bee', 'Q-Bee'),
  ('mdl_935dedfeb1d4a30e86e0', 'Jay Cutler', 'Jay Cutler'),
  ('mdl_93be42fe77b0641688f3', 'Morrigan Aensland', 'Morrigan Aensland'),
  ('mdl_950acdd19b524c9614dc', 'Predador', 'Predador'),
  ('mdl_95859c2dafdb5da8f184', 'Mística', 'Mística'),
  ('mdl_95a1c56cab293e421ee1', 'Evil Buu', 'Majin Buu'),
  ('mdl_95ce1da0b1e7d37db5a1', 'Sora e Biyomon', 'Sora e Biyomon'),
  ('mdl_96135f53934330514880', 'Adão Negro e Senhor Destino', 'Adão Negro e Senhor Destino'),
  ('mdl_9637f3451208253caa89', 'Vegeta', 'Vegeta'),
  ('mdl_967dd9fad28747aab0fd', 'Darth Maul', 'Darth Maul'),
  ('mdl_968b35581e408860c35c', 'Leon S. Kennedy', 'Leon S. Kennedy'),
  ('mdl_970802a12cabac5642ee', 'Vegetto', 'Vegetto'),
  ('mdl_972a8142795fc7116ae7', 'Superman', 'Superman'),
  ('mdl_973b9b7f0fb117c75551', 'Tanjiro vs Rui', 'Tanjiro vs Rui'),
  ('mdl_97ba33fe02eaf0f9a009', 'Sexteto Sinistro', 'Sexteto Sinistro'),
  ('mdl_97ef0cc2a8a3e81dde35', 'Izzy e Tentomon', 'Izzy e Tentomon'),
  ('mdl_988b2cda66e72db69c4d', 'Capitã Marvel', 'Capitã Marvel'),
  ('mdl_989080bc47d1362b7bbf', 'Lunch', 'Lunch'),
  ('mdl_99151379ab4aca7e67c2', 'Big Daddy', 'Big Daddy'),
  ('mdl_992661c8bdf934c80ffa', 'Hinata Hyuga', 'Hinata Hyuga'),
  ('mdl_9928e7d13ac91d78d836', 'Hinata Hyuga', 'Hinata Hyuga'),
  ('mdl_9a2942f442dd5ab941d4', 'Illidan Stormrage', 'Illidan Stormrage'),
  ('mdl_9ab2ad4f3188edddc838', 'X-23', 'X-23'),
  ('mdl_9b63b837b2d0721ed5c2', 'Vegeta', 'Vegeta'),
  ('mdl_9ba108827481ef399d3f', 'AT-AT', 'AT-AT'),
  ('mdl_9bb7b88a64bf7e17b6b0', 'Oozaru Vegeta', 'Vegeta'),
  ('mdl_9c79e52034abdfaeff8e', 'Homem-Aranha vs Venom', 'Homem-Aranha vs Venom'),
  ('mdl_9d093466f3c5e0d40faa', 'Kakashi Hatake', 'Kakashi Hatake'),
  ('mdl_9d2944f73a38f2007d8b', 'Coola', 'Coola'),
  ('mdl_9d7d49ed8810653e62e2', 'Akame vs Esdeath', 'Akame vs Esdeath'),
  ('mdl_9e7213da423e0abf8710', 'Batman e Flash', 'Batman e Flash'),
  ('mdl_9e8d429acffe8d3a08da', 'Goku e Shenlong', 'Goku e Shenlong'),
  ('mdl_9f1059d3e0b2cc8a05ed', 'Gohan e Trunks', 'Gohan e Trunks'),
  ('mdl_9f23375a9e66d4e9bc48', 'Superman', 'Superman'),
  ('mdl_9f5e752ea99121dc578d', 'Shazam', 'Shazam'),
  ('mdl_9f7b766f53c754f9c460', 'Ichigo e Zangetsu', 'Ichigo e Zangetsu'),
  ('mdl_9fae030375426cf3917a', 'Noiva de Frankenstein', 'Noiva de Frankenstein'),
  ('mdl_9fc7bf49043e6953b0c6', 'Goku criança', 'Goku'),
  ('mdl_9fd9ab2bbf0574e985da', 'Goku, Vegeta e Gogeta', 'Goku, Vegeta e Gogeta'),
  ('mdl_a05f8b814c460f652ad5', 'Goku e Coola', 'Goku e Coola'),
  ('mdl_a140db9b046d71243799', 'Katsuki Bakugo', 'Katsuki Bakugo'),
  ('mdl_a16c6e7528f1bfdf9d12', 'Astarion', 'Astarion'),
  ('mdl_a16c7199c24eb55d3eb2', 'Hashirama Senju', 'Hashirama Senju'),
  ('mdl_a1726964535f4f3a454a', 'Predador', 'Predador'),
  ('mdl_a1b852991b2387da7be1', 'Vegeta', 'Vegeta'),
  ('mdl_a1bbae23bb88ea4d0a3a', 'Tanjiro e Nezuko', 'Tanjiro e Nezuko'),
  ('mdl_a2233bea509e2fdda88d', 'Expedition 33', 'Expedition 33'),
  ('mdl_a3bebd819a9f3d1d3b5b', 'Madara Uchiha', 'Madara Uchiha'),
  ('mdl_a4229b8132cbe9f23e10', 'Sarutobi', 'Sarutobi'),
  ('mdl_a507fd2dfb62ded45a8c', 'Gohan', 'Gohan'),
  ('mdl_a55b16b632891420ee0f', 'Eldon Tyrell', 'Eldon Tyrell'),
  ('mdl_a5917e0a7e40f76bcb84', 'Donkey Kong', 'Donkey Kong'),
  ('mdl_a65cf1080951b2470036', 'Ryo Sanada', 'Ryo Sanada'),
  ('mdl_a6a081f8daabd4d6a518', 'Majin Vegeta e Majin Buu', 'Majin Vegeta e Majin Buu'),
  ('mdl_a7882852f04cae829374', 'Gohan vs Kid Buu', 'Gohan vs Kid Buu'),
  ('mdl_a803ad86d6d64589b030', 'Daenerys Targaryen', 'Daenerys Targaryen'),
  ('mdl_a808f6ca6b72a913ffea', 'Spider-Gwen', 'Spider-Gwen'),
  ('mdl_a830e65b50c076e1f3e0', 'Senhor Destino', 'Senhor Destino'),
  ('mdl_a848bb44f9d98aad0fe1', 'Morrigan Aensland', 'Morrigan Aensland'),
  ('mdl_a86e2e6351a7c576b2a3', 'Homem-Aranha vs Duende Verde', 'Homem-Aranha vs Duende Verde'),
  ('mdl_a880fa6a764ba710592c', 'Tobirama Senju', 'Tobirama Senju'),
  ('mdl_a8af027b44385f0607aa', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_a8bc7dfc982503c46967', 'Demolidor x Rei do Crime', 'Demolidor x Rei do Crime'),
  ('mdl_a8d056f01ab65261739c', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_a8f7b0a5e65dff8375b3', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_a95afa4c87b16a6d2558', 'Exterminador', 'Exterminador'),
  ('mdl_aa01d8eac0a67f54a8ef', 'Vegeta', 'Vegeta'),
  ('mdl_aaadde19f8c15850a82e', 'Arqueiro Verde', 'Arqueiro Verde'),
  ('mdl_ab4527f876a56ded680d', 'Bowser e Bowser Jr', 'Bowser e Bowser Jr'),
  ('mdl_ac35b31b0a59ce763fee', 'Superman', 'Superman'),
  ('mdl_ac83ea86bb27b04ef3fe', 'Aquaman', 'Aquaman'),
  ('mdl_acda6280da4a2a18aebd', 'Hulk', 'Hulk'),
  ('mdl_ad36bb14ef40240a4bb8', 'Constantine', 'Constantine'),
  ('mdl_ae30fcb7890669fd74ef', 'Arnold Schwarzenegger', 'Arnold Schwarzenegger'),
  ('mdl_aecd2b7c85b80ba3cb49', 'Goku e Janemba', 'Goku e Janemba'),
  ('mdl_af0df02b0727cb1e8ec8', 'Vegeta', 'Vegeta'),
  ('mdl_af340da9545767612eb1', 'Homem-Aranha e Hulk', 'Homem-Aranha e Hulk'),
  ('mdl_af4e79ab1b1854699b86', 'Cavaleiro da Lua', 'Cavaleiro da Lua'),
  ('mdl_af83b6468c649ed6bd9d', 'Super Buu', 'Majin Buu'),
  ('mdl_af965f27f09ae97c539a', 'Inosuke Hashibira', 'Inosuke Hashibira'),
  ('mdl_b09780a99b16a9dea0cb', 'Trap Jaw', 'Trap Jaw'),
  ('mdl_b0d248c345eadbb6fc1b', 'Golden Freeza', 'Freeza'),
  ('mdl_b11403664ba57639e061', 'Gavião Negro', 'Gavião Negro'),
  ('mdl_b1abf8fae08602a3a540', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_b269572707c3b35d24a7', 'Professor X', 'Professor X'),
  ('mdl_b2aff8cc890d9f7e4752', 'Trunks e Cell', 'Trunks e Cell'),
  ('mdl_b2e687ad2df1c23d78fd', 'E. Honda', 'E. Honda'),
  ('mdl_b3745e8bb0e5a0f30772', 'Homem-Aranha vs Duende Verde', 'Homem-Aranha vs Duende Verde'),
  ('mdl_b460ad7dd3d9da6c6130', 'X-23', 'X-23'),
  ('mdl_b4cd4520ea801b92180f', 'Gohan', 'Gohan'),
  ('mdl_b4df5fa4950e619e4b60', 'Sasuke Uchiha', 'Sasuke Uchiha'),
  ('mdl_b52267d66b29b887ce6b', 'Wolverine vs Dentes-de-Sabre', 'Wolverine vs Dentes-de-Sabre'),
  ('mdl_b58927139d095998a3f0', 'Dante Alighieri', 'Dante Alighieri'),
  ('mdl_b5c9468b5f521229da7b', 'Senhor das Estrelas', 'Senhor das Estrelas'),
  ('mdl_b605e4e1218642a23664', 'Vegeta', 'Vegeta'),
  ('mdl_b623d9c7fdb268331bc0', 'Kid Buu', 'Majin Buu'),
  ('mdl_b634f75d8f134d824290', 'Wolverine vs Hulk', 'Wolverine vs Hulk'),
  ('mdl_b68b08604486f58d9051', 'Thorin Escudo de Carvalho', 'Thorin Escudo de Carvalho'),
  ('mdl_b723b4a58b29c390099d', 'Hashirama e Madara', 'Hashirama e Madara'),
  ('mdl_b79c0698b8b3c6d1bc02', 'Dawn e Piplup', 'Dawn e Piplup'),
  ('mdl_b7de90d0d6e57ef3f8ab', 'Change Pegasus', 'Change Pegasus'),
  ('mdl_b81a517299676a4238b9', 'Golden Freeza', 'Freeza'),
  ('mdl_b85f5574ea999694a4c2', 'Dona Florinda', 'Dona Florinda'),
  ('mdl_b877dcc30966969be72e', 'Shiryu e Dohko', 'Shiryu e Dohko'),
  ('mdl_b87c4181813502e358e3', 'Darkseid', 'Darkseid'),
  ('mdl_b8a25f0088842dbeda0c', 'Lucy e David', 'Lucy e David'),
  ('mdl_b8b55d74d151dee2a20b', 'Super Buu', 'Majin Buu'),
  ('mdl_b8c9f00a3615580c0b7f', 'Vegetto', 'Vegetto'),
  ('mdl_b9557a58fdae990ece87', 'Daenerys e Drogon', 'Daenerys e Drogon'),
  ('mdl_b997a6c3b30975c3e9e1', 'Saul Goodman', 'Saul Goodman'),
  ('mdl_b9cdac8cfd96b9d97ca3', 'Cavaleiro da Morte', 'Cavaleiro da Morte'),
  ('mdl_b9f7c35b7757592868a2', 'Bardock', 'Bardock'),
  ('mdl_bacc2cae03f5277604a8', 'Goku criança', 'Goku'),
  ('mdl_bb6b835dce88fd473036', 'Adão Negro', 'Adão Negro'),
  ('mdl_bb7a2c09fc1169b1e78e', 'Feiticeira Escarlate', 'Feiticeira Escarlate'),
  ('mdl_bb7a92443b462a45ea92', 'Capitã Marvel', 'Capitã Marvel'),
  ('mdl_bc16f59fbe311274e176', 'Alucard', 'Alucard'),
  ('mdl_bcef5c218da2e56ee33e', 'Super Buu', 'Majin Buu'),
  ('mdl_bcf35d4718ee9bb71db7', 'Thanos e Sentry', 'Thanos e Sentry'),
  ('mdl_bd5d97acbf0c42140197', 'Kakashi Hatake', 'Kakashi Hatake'),
  ('mdl_bda3f9751db89785e4e0', 'Superman', 'Superman'),
  ('mdl_bdde523aa7ec7b75a268', 'Izuku Midoriya', 'Izuku Midoriya'),
  ('mdl_be3b6ab70d57c59d67a4', 'Goku e Shenlong', 'Goku e Shenlong'),
  ('mdl_bf6da9eb1ae723d09f08', 'Princesa Zelda', 'Princesa Zelda'),
  ('mdl_c02ca9058bf30e6cd6c5', 'Trunks do Futuro', 'Trunks'),
  ('mdl_c098e5dda46abc115903', 'Ketheric Thorm', 'Ketheric Thorm'),
  ('mdl_c09fec7698fd927e1d16', 'Dragão de Gelo', 'Dragão de Gelo'),
  ('mdl_c1d24689dd8122ed36b8', 'Oozaru Vegeta', 'Vegeta'),
  ('mdl_c1e6f6c9ea71292472c3', 'Fanático', 'Fanático'),
  ('mdl_c37d85eb002096310fd1', 'Pacificador', 'Pacificador'),
  ('mdl_c3bff7add50a3a84bac8', 'Broly', 'Broly'),
  ('mdl_c5d659f55441eaa70812', 'Rainha Alien', 'Rainha Alien'),
  ('mdl_c600085918d7cb602210', 'Supergirl', 'Supergirl'),
  ('mdl_c6d65eee756b21d009d3', 'Dr. Zaius', 'Dr. Zaius'),
  ('mdl_c7509890c251222e815e', 'Shoto Todoroki', 'Shoto Todoroki'),
  ('mdl_c895d5041056cd6029a9', 'Capuz Vermelho vs Coringa', 'Capuz Vermelho vs Coringa'),
  ('mdl_c89d1fa6a29c15010a65', 'Vegeta', 'Vegeta'),
  ('mdl_c89e72e2b419ab086032', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_c8d955a1c243c9d94510', 'Gustavo Fring', 'Gustavo Fring'),
  ('mdl_c8e9d9af0989a1955031', 'Cammy White', 'Cammy White'),
  ('mdl_c915c110ee6535ceb6b0', 'Darth Malgus', 'Darth Malgus'),
  ('mdl_c947f55fc592b55475c4', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_c9cb034ecb8f71d14eec', 'Vegeta', 'Vegeta'),
  ('mdl_ca3e256d6d02c2322766', 'Master Chief', 'Master Chief'),
  ('mdl_ca56ba567faf213b881f', 'Senhor das Estrelas', 'Senhor das Estrelas'),
  ('mdl_ca77a2d70b61c29469fe', 'Oozaru Vegeta', 'Vegeta'),
  ('mdl_cb43c8d54921e810d81d', 'Soul of Cinder', 'Soul of Cinder'),
  ('mdl_cb51000743d4ca8f89da', 'Bat-Família', 'Bat-Família'),
  ('mdl_cbc50b5e16b433f40020', 'Blaster LL-30', 'Blaster LL-30'),
  ('mdl_cca786786be2c319be05', 'Altaïr Ibn-La''Ahad', 'Altaïr Ibn-La''Ahad'),
  ('mdl_cccde9e31a2027711965', 'Rainha Vermelha', 'Rainha Vermelha'),
  ('mdl_cd5a70d59812a3d9807d', 'Lunch', 'Lunch'),
  ('mdl_cd903f70701e58e1fc1b', 'Cavaleiro da Lua', 'Cavaleiro da Lua'),
  ('mdl_cdbc215b5c74505ea915', 'Vegeta', 'Vegeta'),
  ('mdl_ce095b54eb5d3b574a79', 'Indominus Rex', 'Indominus Rex'),
  ('mdl_cea55f7f13dcaa99ebb3', 'Aquaman', 'Aquaman'),
  ('mdl_ceb82604203c652fbed8', 'Malévola', 'Malévola'),
  ('mdl_cede383c9b593a2c49a1', 'Crossbreed Priscilla', 'Crossbreed Priscilla'),
  ('mdl_ceff5a98e935ca497337', 'Ash e Pikachu', 'Ash e Pikachu'),
  ('mdl_cfd01a4a6d9de1cb2cd5', 'Dante e Vergil', 'Dante e Vergil'),
  ('mdl_cfde54ee5ef0d4abe616', 'Darkseid', 'Darkseid'),
  ('mdl_d076960a81de17fdfcd3', 'Wolverine vs Dentes-de-Sabre', 'Wolverine vs Dentes-de-Sabre'),
  ('mdl_d0a7723294827c63a0c5', 'Michael Myers', 'Michael Myers'),
  ('mdl_d11392b4beb126340f39', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_d1794c4e3bcda952e536', 'Earthworm Jim', 'Earthworm Jim'),
  ('mdl_d1c32e29346fa053d9db', 'Joseph Seed', 'Joseph Seed'),
  ('mdl_d1fb92ff5d196c8e09c5', 'Manopla do Infinito', 'Manopla do Infinito'),
  ('mdl_d236416a710327743eeb', 'T-800', 'T-800'),
  ('mdl_d24c6ac29d0079eac67e', 'Homem-Aranha vs Venom', 'Homem-Aranha vs Venom'),
  ('mdl_d286733b2915a58e57e5', 'Lady Maria', 'Lady Maria'),
  ('mdl_d2a0429c6ec15410ee56', 'Yamcha e Puar', 'Yamcha e Puar'),
  ('mdl_d32ca22570974ce4f0b6', 'Rastejante', 'Rastejante'),
  ('mdl_d34fafecb09aab90f798', 'King Kong', 'King Kong'),
  ('mdl_d4434bde56613a341e5d', 'Capitã Marvel', 'Capitã Marvel'),
  ('mdl_d45812f5275f7ba74725', 'Edward Kenway', 'Edward Kenway'),
  ('mdl_d472de14b1fcfa49150d', 'Monkey D. Luffy', 'Monkey D. Luffy'),
  ('mdl_d48d0321e5f6437f1bce', 'WilyKat', 'WilyKat'),
  ('mdl_d4e4aad44b227ebe6a04', 'Goku, Piccolo e Raditz', 'Goku, Piccolo e Raditz'),
  ('mdl_d52f8a6a9bc02f1f2323', 'Wolverine vs Dentes-de-Sabre', 'Wolverine vs Dentes-de-Sabre'),
  ('mdl_d625e4154078047827f0', 'Katsuki Bakugo', 'Katsuki Bakugo'),
  ('mdl_d62ca10dec0c15f5508b', 'Zatanna', 'Zatanna'),
  ('mdl_d664ec10158dae27c8ce', 'Sasuke Uchiha', 'Sasuke Uchiha'),
  ('mdl_d7c03c93cca5a4c460fc', 'Goku', 'Goku'),
  ('mdl_d822c2582bcc102e6ef5', 'Naruto e Neji', 'Naruto e Neji'),
  ('mdl_d874ac0c89f0092b4555', 'Rick e Morty', 'Rick e Morty'),
  ('mdl_d8999f5e4f9a2b29440c', 'Coola', 'Coola'),
  ('mdl_d8b8de6f1225a105f960', 'Goku', 'Goku'),
  ('mdl_d9272a7f6fd42594a0f7', 'Golden Oozaru', 'Golden Oozaru'),
  ('mdl_d93e5a4959089c8130e1', 'Homem-Aranha vs Venom', 'Homem-Aranha vs Venom'),
  ('mdl_da1fbe8b05079b5098fd', 'Superman', 'Superman'),
  ('mdl_da206f0798844f83d459', 'Fanático', 'Fanático'),
  ('mdl_da82b6775066abce9064', 'Lae''Zel', 'Lae''Zel'),
  ('mdl_dacfa5e4464ba2e13eaa', 'Lorde Voldemort', 'Lorde Voldemort'),
  ('mdl_dae4be974cdb7f10ab6d', 'Michael Jackson', 'Michael Jackson'),
  ('mdl_db2a80ba704cbf52682f', 'Hulk Vermelho', 'Hulk Vermelho'),
  ('mdl_dc045bae8fdd94ba622f', 'Mimi e Palmon', 'Mimi e Palmon'),
  ('mdl_dc0b010cf4d5f6ee8c4e', 'Jean Grey e Ciclope', 'Jean Grey e Ciclope'),
  ('mdl_dc47b422a170795c16c2', 'WilyKit e WilyKat', 'WilyKit e WilyKat'),
  ('mdl_dc75a8c0af5b0d852743', 'Cammy White', 'Cammy White'),
  ('mdl_dd16a0ce57421ec5e6bc', 'Magneto e Wolverine', 'Magneto e Wolverine'),
  ('mdl_dd387034bdcad184700c', 'Trunks', 'Trunks'),
  ('mdl_ddd90c6d7c23a05b7cec', 'Mulher-Maravilha', 'Mulher-Maravilha'),
  ('mdl_df7b9a1a71cb2ccd957d', 'Aquaman', 'Aquaman'),
  ('mdl_df966668990d829ea5da', 'Superman', 'Superman'),
  ('mdl_dfb246f9ea2df6fff30a', 'Arthur Morgan', 'Arthur Morgan'),
  ('mdl_dfea951898993a6790e1', 'Dorian Yates', 'Dorian Yates'),
  ('mdl_e04abaa624993ac4f26d', 'Yamcha', 'Yamcha'),
  ('mdl_e12c31c8b7688869dbf0', 'Maki e Toji', 'Maki e Toji'),
  ('mdl_e1aa7dec6e1d85fa8cf3', 'John McClane', 'John McClane'),
  ('mdl_e1b4605a96f93b550005', 'Justiça', 'Justiça'),
  ('mdl_e2154e6a9b8c91c97ac2', 'Sangonomiya Kokomi', 'Sangonomiya Kokomi'),
  ('mdl_e21e87cd80d42a9529d2', 'Fanático', 'Fanático'),
  ('mdl_e2d20938044ce2222a54', 'O Coisa', 'O Coisa'),
  ('mdl_e2dedb5a6490c735b2bc', 'Pennywise', 'Pennywise'),
  ('mdl_e2fe5fd9a9732f6488f4', 'Joe e Gomamon', 'Joe e Gomamon'),
  ('mdl_e32e50d2603e8b2285c2', 'Bat-Família', 'Bat-Família'),
  ('mdl_e3e5091ade2d538ced4f', 'Mulher-Hulk', 'Mulher-Hulk'),
  ('mdl_e479420615bcfd655fc3', 'Fanático', 'Fanático'),
  ('mdl_e4d356f2c4ee0a92e6a9', 'Wolverine e Deadpool', 'Wolverine e Deadpool'),
  ('mdl_e531d7641184dc0eda3e', 'Colossus e Wolverine', 'Colossus e Wolverine'),
  ('mdl_e6d0b5f360c3edc61927', 'Broly', 'Broly'),
  ('mdl_e77103039b80be859ca9', 'Mario e Yoshi', 'Mario e Yoshi'),
  ('mdl_e79e9bd812880f451308', 'Gohan', 'Gohan'),
  ('mdl_e7ab7e85237249ca1afb', 'Darth Revan', 'Darth Revan'),
  ('mdl_e7c76abc0e3c3207b7fa', 'Gogeta', 'Gogeta'),
  ('mdl_e847805246682aad1ca1', 'Dark Lord', 'Dark Lord'),
  ('mdl_e8481952a07fe9ed81a3', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_e972c08df3c30aac10bc', 'Vegeta', 'Vegeta'),
  ('mdl_eadcfd321b548fa0a49c', 'Aranhaverso', 'Aranhaverso'),
  ('mdl_eb70e116480ba36530d0', 'Chihiro e Haku', 'Chihiro e Haku'),
  ('mdl_eb8b36c11b31b9fb8e03', 'X-23', 'X-23'),
  ('mdl_ebbb6d32cf76910119e5', 'Goku e Bills', 'Goku e Bills'),
  ('mdl_ec917d691e0405a7b9d6', 'Cammy White', 'Cammy White'),
  ('mdl_ecacd08d22176e373319', 'Superman', 'Superman'),
  ('mdl_ecb19280d69761b327c3', 'Vegeta', 'Vegeta'),
  ('mdl_ed5c4dfc82890a6b34d3', 'O Máscara', 'O Máscara'),
  ('mdl_ed80ee4573626a8e12c4', 'Super Choque', 'Super Choque'),
  ('mdl_ede7d556559b2d436f30', 'Aquaman', 'Aquaman'),
  ('mdl_ee0c634ad54a7e9cd83a', 'Goku', 'Goku'),
  ('mdl_ee8122becc0fa4771816', 'Legolas e Troll', 'Legolas e Troll'),
  ('mdl_eecf829ba068be95fe72', 'Superman', 'Superman'),
  ('mdl_eee7f66f4837b9180e22', 'Goku Black', 'Goku Black'),
  ('mdl_eeeb5ff0c4b22b5340de', 'C-3PO', 'C-3PO'),
  ('mdl_eef4ac48a22f7ec1a6cb', 'She-Ra', 'She-Ra'),
  ('mdl_ef3b8aba8c436679842b', 'Vegetto e Majin Buu', 'Vegetto e Majin Buu'),
  ('mdl_f08dc0e679e5b97af72a', 'Super Buu', 'Majin Buu'),
  ('mdl_f0ff465241745c02d1ee', 'Super Buu', 'Majin Buu'),
  ('mdl_f14db1ad06b5266204ab', 'Jesse Pinkman', 'Jesse Pinkman'),
  ('mdl_f1a01d922351d31c7e01', 'Gohan', 'Gohan'),
  ('mdl_f1e8ce3109b7f86f8749', 'Vol''jin', 'Vol''jin'),
  ('mdl_f245abab59bf62fc7763', 'Homem Invisível', 'Homem Invisível'),
  ('mdl_f2774e37189c2080d6bd', 'Afro Samurai', 'Afro Samurai'),
  ('mdl_f29c8bd63e0a7fa06715', 'Flash', 'Flash'),
  ('mdl_f3b32e4eaa5c034a776c', 'Bruce Wayne', 'Batman'),
  ('mdl_f42143613eb090572d20', 'Ochaco Uraraka', 'Ochaco Uraraka'),
  ('mdl_f4c013223c03a66220f7', 'Mística', 'Mística'),
  ('mdl_f53a07f45248c4ef41dc', 'Gato de Batalha', 'Gato de Batalha'),
  ('mdl_f61f3d459a5ae92303a8', 'Itachi Uchiha', 'Itachi Uchiha'),
  ('mdl_f736bea2bc25ccbe7e83', 'Cammy White', 'Cammy White'),
  ('mdl_f7e845886597eb0729b5', 'Trunks', 'Trunks'),
  ('mdl_f84d8de979f63e0af16e', 'Kid Buu', 'Majin Buu'),
  ('mdl_f850adeddf6e45323582', 'Earthworm Jim', 'Earthworm Jim'),
  ('mdl_f8b16d62cdecf4b241d6', 'Baby Groot', 'Groot'),
  ('mdl_f8f3006b5aef1c4fb378', 'Homem-Aranha vs Spawn', 'Homem-Aranha vs Spawn'),
  ('mdl_f919234ddae396d94049', 'Pyramid Head', 'Pyramid Head'),
  ('mdl_f9bd3bf8154114f32844', 'Jiban', 'Jiban'),
  ('mdl_fb51188c5909b9c33358', 'Arnold Schwarzenegger', 'Arnold Schwarzenegger'),
  ('mdl_fbab69136e286594af08', 'Gohan', 'Gohan'),
  ('mdl_fc82de22390fecd6bcb0', 'Goku criança', 'Goku'),
  ('mdl_fd43f5f43ff6aad74cee', 'Goku', 'Goku'),
  ('mdl_fd4a4ab0deab878edd88', 'Hulk vs Wolverine', 'Hulk vs Wolverine'),
  ('mdl_fe16eee3dc8cfc9ef3e7', 'Homem-Aranha', 'Homem-Aranha'),
  ('mdl_fe4acfbda75a25a13f93', 'Goku e Freeza', 'Goku e Freeza'),
  ('mdl_fe505be5db159d9dbb68', 'O Coisa', 'O Coisa'),
  ('mdl_ff462d60a77175d98aa2', 'Supergirl', 'Supergirl'),
  ('mdl_ffa1a1b11e3b5ca28db8', 'Warrior Lady', 'Warrior Lady');

-- O mesmo personagem escrito de dois jeitos dentro da série.
create table private_api.public_catalog_character_aliases (
  franchise_slug text not null,
  alias text not null,
  character_name text not null,
  primary key (franchise_slug, alias)
);
insert into private_api.public_catalog_character_aliases (franchise_slug, alias, character_name) values
  ('street-fighter', 'Cammy', 'Cammy White'),
  ('street-fighter', 'Juri', 'Juri Han'),
  ('street-fighter', 'Ken', 'Ken Masters'),
  ('tomb-raider', 'Lara', 'Lara Croft'),
  ('final-fantasy', 'Cloud', 'Cloud Strife'),
  ('final-fantasy', 'Tifa', 'Tifa Lockhart'),
  ('sexta-feira-13', 'Jason', 'Jason Voorhees'),
  ('os-cavaleiros-do-zodiaco', 'Mu', 'Mu de Áries'),
  ('os-cavaleiros-do-zodiaco', 'Camus', 'Camus de Aquário'),
  ('os-cavaleiros-do-zodiaco', 'Shura', 'Shura de Capricórnio'),
  ('os-cavaleiros-do-zodiaco', 'Dohko', 'Dohko de Libra'),
  ('os-cavaleiros-do-zodiaco', 'Afrodite', 'Afrodite de Peixes'),
  ('os-cavaleiros-do-zodiaco', 'Aldebaran', 'Aldebaran de Touro'),
  ('os-cavaleiros-do-zodiaco', 'Aiolos', 'Aiolos de Sagitário'),
  ('os-cavaleiros-do-zodiaco', 'Aiolia', 'Aiolia de Leão'),
  ('os-cavaleiros-do-zodiaco', 'Ikki', 'Ikki de Fênix'),
  ('os-cavaleiros-do-zodiaco', 'Saga', 'Saga de Gêmeos'),
  ('starcraft', 'Kerrigan', 'Sarah Kerrigan'),
  ('metroid', 'Samus', 'Samus Aran'),
  ('the-king-of-fighters', 'Mai', 'Mai Shiranui'),
  ('dc-comics', 'Batman Who Frags', 'Batman que Ri'),
  ('dc-comics', 'General Zod', 'Zod'),
  ('dc-comics', 'Batman Who Laughs', 'Batman que Ri'),
  ('hollow-knight', 'The Knight', 'Hollow Knight'),
  ('hollow-knight', 'Knight', 'Hollow Knight'),
  ('warhammer-40-000', 'Titus', 'Demetrian Titus'),
  ('cyberpunk', 'Lucy', 'Lucy Kushinada'),
  ('cyberpunk-edgerunners', 'Lucy', 'Lucy Kushinada'),
  ('neon-genesis-evangelion', 'Asuka Langley', 'Asuka Langley Soryu'),
  ('harry-potter', 'Voldemort', 'Lorde Voldemort'),
  ('one-piece', 'Zoro', 'Roronoa Zoro'),
  ('one-piece', 'Luffy', 'Monkey D. Luffy'),
  ('one-piece', 'Ryuma', 'Shimotsuki Ryuma'),
  ('naruto', 'Naruto', 'Naruto Uzumaki'),
  ('naruto', 'Sarutobi', 'Hiruzen Sarutobi'),
  ('naruto', 'Kakashi', 'Kakashi Hatake'),
  ('naruto', 'Sasuke', 'Sasuke Uchiha'),
  ('naruto', 'Kisame', 'Kisame Hoshigaki'),
  ('naruto', 'Tsunade Senju', 'Tsunade'),
  ('tartarugas-ninja', 'Ronin', 'Last Ronin'),
  ('tartarugas-ninja', 'April', 'April O''Neil'),
  ('tartarugas-ninja', 'Tartarugas', 'Tartarugas Ninja'),
  ('marvel', 'Rocket', 'Rocket Raccoon'),
  ('marvel', 'Mary Jane', 'Mary Jane Watson'),
  ('marvel', 'Madelyne', 'Madelyne Pryor'),
  ('marvel', 'Thor (Jane Foster)', 'Poderosa Thor'),
  ('marvel', 'Jane Foster', 'Poderosa Thor'),
  ('marvel', 'Demolidor (parede)', 'Demolidor'),
  ('marvel', 'Motoqueiro Fantasma (Carter Slade)', 'Motoqueiro Fantasma'),
  ('o-senhor-dos-aneis', 'Rei Bruxo', 'Rei Bruxo de Angmar'),
  ('league-of-legends', 'Caitlyn', 'Caitlyn Kiramman'),
  ('resident-evil', 'Grace', 'Grace Ashcroft'),
  ('critical-role', 'Jester', 'Jester Lavorre'),
  ('the-witcher', 'Yennefer', 'Yennefer de Vengerberg'),
  ('fallout', 'Lucy', 'Lucy MacLean'),
  ('fate', 'Mordred', 'Mordred Pendragon'),
  ('assassin-s-creed', 'Edward', 'Edward Kenway'),
  ('assassin-s-creed', 'Ezio', 'Ezio Auditore'),
  ('kaiju-no-8', 'Kaiju', 'Kaiju No. 8'),
  ('fullmetal-alchemist', 'Edward', 'Edward Elric'),
  ('mass-effect', 'Shepard', 'Jane Shepard'),
  ('dandadan', 'Evil Eye', 'Jin Enjoji'),
  ('dandadan', 'Jin Enjoji Evil Eye', 'Jin Enjoji'),
  ('dragon-ball', 'Piccolo Daimao', 'Piccolo Daimaoh'),
  ('dragon-ball', 'Dragon Ball Pack', 'Pack Dragon Ball'),
  ('dragon-ball', 'Recoome', 'Rikum'),
  ('dragon-ball', 'Burter', 'Boter'),
  ('dragon-ball', 'Vegito', 'Vegetto'),
  ('dragon-ball', 'Omega Shenlong', 'Omega Shenron'),
  ('dragon-ball', 'Evil Buu', 'Majin Buu'),
  ('dragon-ball', 'Trunks do Futuro', 'Trunks'),
  ('dragon-ball', 'Golden Oozaru', 'Vegeta'),
  ('dragon-ball', 'Chi-Chi', 'Chichi'),
  ('pokemon', 'Alolan Ninetales', 'Ninetales de Alola'),
  ('pokemon', 'Alolan Golem', 'Golem de Alola'),
  ('pokemon', 'Hisuian Samurott', 'Samurott de Hisui'),
  ('star-wars', 'Mandalorian', 'Mandaloriano'),
  ('star-wars', 'Jabba', 'Jabba, o Hutt'),
  ('star-wars', 'Jabba the Hutt', 'Jabba, o Hutt'),
  ('demon-slayer', 'Shinazugawa', 'Sanemi Shinazugawa'),
  ('demon-slayer', 'Sanemi', 'Sanemi Shinazugawa'),
  ('demon-slayer', 'Tanjiro', 'Tanjiro Kamado'),
  ('demon-slayer', 'Inosuke', 'Inosuke Hashibira'),
  ('demon-slayer', 'Rengoku', 'Kyojuro Rengoku'),
  ('demon-slayer', 'Zenitsu', 'Zenitsu Agatsuma'),
  ('super-mario', 'Peach', 'Princesa Peach'),
  ('god-of-war', 'Faye', 'Faye Laufey');

-- Série: nome oficial, categoria única e, se for repetida, para onde foi.
create table private_api.public_catalog_series (
  slug text primary key,
  moved_to text,
  name text not null,
  category_slug text not null
);
with moved(slug, target) as (values
  ('red-dead-redemption-2', 'red-dead-redemption'),
  ('baldur-s-gate-3', 'baldur-s-gate'),
  ('cyberpunk-2077', 'cyberpunk'),
  ('mumia', 'a-mumia'),
  ('fantasma-da-opera', 'o-fantasma-da-opera'),
  ('o-fantasma', 'fantasma'),
  ('a-mascara', 'o-mascara'),
  ('dota', 'dota-2'),
  ('a-pantera-cor-de-rosa', 'pantera-cor-de-rosa'),
  ('asterix', 'asterix-e-obelix-franquia'),
  ('conan-o-barbaro', 'conan'),
  ('crash', 'crash-bandicoot'),
  ('rocky', 'rocky-balboa'),
  ('helldivers-2', 'helldivers'),
  ('final-fantasy-vii', 'final-fantasy'),
  ('grand-theft-auto-vi', 'grand-theft-auto'),
  ('elric-of-melnibone', 'elric'),
  ('sekiro-shadows-die-twice', 'sekiro'),
  ('horizon-zero-dawn', 'horizon'),
  ('herois-individuais', 'marvel'),
  ('equipes-e-grupos', 'marvel'),
  ('personagens-extras-e-outros', 'red-sonja')),
label(slug, name) as (values
  ('akame-ga-kill', 'Akame ga Kill!'),
  ('clair-obscur-expedition-33', 'Clair Obscur: Expedition 33'),
  ('cyberpunk-edgerunners', 'Cyberpunk: Edgerunners'),
  ('darkstalkers', 'Darkstalkers'),
  ('os-sete-pecados-capitais', 'Os Sete Pecados Capitais'),
  ('oshi-no-ko', 'Oshi no Ko'),
  ('re-zero', 'Re:Zero'),
  ('starcraft', 'StarCraft'),
  ('baldur-s-gate', 'Baldur''s Gate'),
  ('o-mascara', 'O Máscara'),
  ('red-sonja', 'Red Sonja'),
  ('helldivers', 'Helldivers'),
  ('red-dead-redemption', 'Red Dead Redemption'),
  ('rocky-balboa', 'Rocky'),
  ('asterix-e-obelix-franquia', 'Asterix e Obelix'),
  ('originais-do-studio', 'Criações originais'),
  ('miniaturas-rpg', 'Fantasia e RPG'),
  ('acessorios-props', 'Objetos diversos'),
  ('chibis', 'Chibis originais'),
  ('franquia-a-identificar', 'Outros')),
home(slug, category_slug) as (values
  ('parasyte', 'animes-desenhos'),
  ('capitao-caverna-e-as-panterinhas', 'animes-desenhos'),
  ('dash-kappei', 'animes-desenhos'),
  ('detetive-conan', 'animes-desenhos'),
  ('ranking-of-kings', 'animes-desenhos'),
  ('to-be-hero-x', 'animes-desenhos'),
  ('this-is-fine', 'animes-desenhos'),
  ('o-cao-e-a-raposa', 'animes-desenhos'),
  ('gugure-kokkuri-san', 'animes-desenhos'),
  ('gunbuster', 'animes-desenhos'),
  ('log-horizon', 'animes-desenhos'),
  ('ponyo', 'animes-desenhos'),
  ('the-helpful-fox-senko-san', 'animes-desenhos'),
  ('ane-naru-mono', 'animes-desenhos'),
  ('turma-do-pateta', 'animes-desenhos'),
  ('ninjago', 'animes-desenhos'),
  ('digimon', 'animes-desenhos'),
  ('tamagotchi', 'games'),
  ('monster-girl-quest', 'games'),
  ('killzone', 'games'),
  ('a-hat-in-time', 'games'),
  ('deltarune', 'games'),
  ('medievil', 'games'),
  ('darkest-dungeon', 'games'),
  ('duke-nukem', 'games'),
  ('captain-commando', 'games'),
  ('alerta-vermelho', 'games'),
  ('playstation', 'games'),
  ('no-mundo-de-2020', 'games'),
  ('pokemon', 'games'),
  ('dexter', 'filmes-series'),
  ('trick-r-treat', 'filmes-series'),
  ('sengoku-sentai-go-busters', 'filmes-series'),
  ('the-black-phone', 'filmes-series'),
  ('saw', 'filmes-series'),
  ('the-odyssey', 'filmes-series'),
  ('monty-python-em-busca-do-calice-sagrado', 'filmes-series'),
  ('la-casa-de-papel', 'filmes-series'),
  ('suburban-commando', 'filmes-series'),
  ('mork-mindy', 'filmes-series'),
  ('cheech-chong', 'filmes-series'),
  ('stargate', 'filmes-series'),
  ('ready-player-one', 'filmes-series'),
  ('creed', 'filmes-series'),
  ('power-rangers', 'filmes-series'),
  ('spy-vs-spy', 'quadrinhos'),
  ('invencivel', 'quadrinhos'),
  ('red-sonja', 'quadrinhos'),
  ('oliver-tree', 'pessoas-reais'),
  ('chuck-norris', 'pessoas-reais'),
  ('acessorios-props', 'acessorios-props'),
  ('harley-davidson', 'acessorios-props'),
  ('mcdonald-s', 'acessorios-props'),
  ('louis-vuitton', 'acessorios-props'),
  ('chibis', 'originais-do-studio'),
  ('originais-do-studio', 'originais-do-studio'),
  ('franquia-a-identificar', 'originais-do-studio'),
  ('miniaturas-rpg', 'miniaturas-rpg'),
  ('marvel', 'marvel-dc'),
  ('dc-comics', 'marvel-dc')),
seen as (
  select franchise_slug as slug, franchise_name as name, category_slug as cat, count(*) as total,
         (category_slug in ('chibis', 'acessorios-props', 'miniaturas-rpg', 'curadoria-pendente'))::int as is_format
    from public.public_catalog_models group by 1, 2, 3
),
best as (
  select distinct on (slug) slug,
         case cat when 'pessoas' then 'pessoas-reais' when 'esporte' then 'pessoas-reais'
                  when 'tokusatsu-cultura-japonesa' then 'filmes-series' when 'veiculos' then 'acessorios-props'
                  when 'curadoria-pendente' then 'originais-do-studio' when 'chibis' then 'originais-do-studio'
                  else cat end as cat
    from (select slug, cat, is_format, sum(total) as total from seen group by 1, 2, 3) s
   order by slug, is_format, total desc, cat
),
named as (
  select distinct on (slug) slug, name
    from (select slug, name, sum(total) as total from seen group by 1, 2) s order by slug, total desc, name
)
insert into private_api.public_catalog_series (slug, moved_to, name, category_slug)
select n.slug, m.target, coalesce(l.name, n.name), coalesce(h.category_slug, b.cat)
  from (select slug, name from named
        union all select 'red-sonja', 'Red Sonja' where not exists (select 1 from named where slug = 'red-sonja')) n
  left join best b using (slug)
  left join moved m on m.slug = n.slug
  left join label l on l.slug = n.slug
  left join home h on h.slug = n.slug;
-- Destino que só existia com o nome antigo: a peça fica onde está.
update private_api.public_catalog_series s set moved_to = null
 where moved_to is not null and not exists (select 1 from private_api.public_catalog_series t where t.slug = s.moved_to);

create table private_api.public_catalog_category_names (slug text primary key, name text not null, position integer not null);
insert into private_api.public_catalog_category_names values
  ('animes-desenhos', 'Animes e desenhos', 1), ('games', 'Games', 2), ('marvel-dc', 'Marvel e DC', 3),
  ('filmes-series', 'Filmes e séries', 4), ('originais-do-studio', 'Criações originais', 5),
  ('miniaturas-rpg', 'Fantasia e RPG', 6), ('quadrinhos', 'Quadrinhos', 7),
  ('mitologia-historia', 'Mitologia e história', 8), ('vtuber-vocaloid', 'VTubers e Vocaloid', 9),
  ('pessoas-reais', 'Pessoas reais', 10), ('livros', 'Livros', 11), ('acessorios-props', 'Objetos e veículos', 12);

alter table private_api.public_catalog_name_fixes enable row level security;
alter table private_api.public_catalog_character_aliases enable row level security;
alter table private_api.public_catalog_series enable row level security;
alter table private_api.public_catalog_category_names enable row level security;

-- ------------------------------------------------------------ funções puras
-- Palavras que contam na comparação de dois nomes.
create function private_api.public_catalog_words(p_text text)
returns text[] language sql immutable set search_path = ''
as $fn$
  select coalesce(array_agg(distinct w), '{}') from regexp_split_to_table(
    public.public_catalog_normalize(p_text), '[^[:alnum:]]+') w
   where w <> '' and w not in ('the', 'o', 'a', 'os', 'as', 'e', 'and', 'de', 'da', 'do', 'dos', 'das', 'of');
$fn$;

-- Do parêntese final fica só o que interessa ao cliente: sem escala, medida,
-- "repost", "pre-supported" e afins, que são do arquivo e não da peça.
create function private_api.public_catalog_clean_note(p_note text)
returns text language sql immutable set search_path = ''
as $fn$
  select case
      when note !~ '[[:alpha:]]{3}' or note ~ ',.*,' then null
      when note ~* '^(tas|the animated series)$' then 'Série animada'
      when note ~* '^zombie$' then 'Zumbi'
      else upper(left(note, 1)) || substr(note, 2) end from (
    select btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p_note, ''),
      '(vers[aã]o:|full[ -]?size|life[ -]?size|corpo inteiro|pre-?supported|unsupported|repost|republica[cç][aã]o|nsfw|cl[aá]ssico cinza|\mcinza\M|post misto|postagem|\mmsg [0-9]+|patreonplus|\mrender\M|\mvia [a-z0-9-]+|lite version|vers[aã]o active|dc comics|\mmarvel\M|universal monsters|\mhisuian\M|\malolan?\M|\mgalar(ian)?\M|game aids)', ' ', 'gi'),
      '([0-9]+([.,][0-9]+)? ?(cm|mm)\M|\m[0-9]+[/:][0-9]+\M)', ' ', 'gi'),
      '\s+', ' ', 'g'), ' ,;+&·—-') as note) c;
$fn$;

create function private_api.public_catalog_organize(m public.public_catalog_models)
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

-- ----------------------------------------------------------------- gatilho
create or replace function private_api.public_catalog_model_guard()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
declare
  v_name text;
  v_search text;
begin
  if tg_op = 'INSERT' then
    update public.public_catalog_hidden set snapshot = to_jsonb(new) where model_id = new.id;
    if found then return null; end if;
    if (select auth.uid()) is null
       and private_api.public_catalog_is_adult(new.name, new.variant_name) then
      insert into public.public_catalog_hidden (model_id, slug, name, snapshot, images, reason)
      values (new.id, new.slug, new.name, to_jsonb(new), '[]'::jsonb, 'Conteúdo adulto');
      return null;
    end if;
  end if;
  new := private_api.public_catalog_organize(new);
  -- Nome escolhido no painel vence qualquer regra.
  select name into v_name from public.public_catalog_overrides where model_id = new.id;
  if found then
    new.name := v_name;
    v_search := public.public_catalog_normalize(v_name);
    if position(v_search in new.search_normalized) = 0 then
      new.search_normalized := v_search || ' ' || new.search_normalized;
    end if;
  end if;
  return new;
end;
$fn$;

-- ------------------------------------------------------ séries e contagens
create function public.public_catalog_rebuild()
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  insert into public.public_catalog_categories (slug, name, position)
  select slug, name, position from private_api.public_catalog_category_names
  on conflict (slug) do update set name = excluded.name, position = excluded.position;
  insert into public.public_catalog_franchises (category_slug, slug, name, search_normalized)
  select distinct category_slug, franchise_slug, franchise_name, public.public_catalog_normalize(franchise_name)
    from public.public_catalog_models where telegram_preview is null
  on conflict (category_slug, slug) do update
    set name = excluded.name, search_normalized = excluded.search_normalized;
  perform private_api.public_catalog_recount();
  delete from public.public_catalog_franchises where model_count = 0;
  delete from public.public_catalog_categories where model_count = 0;
  -- Capa da série: a estatueta com mais fotos.
  update public.public_catalog_franchises f set cover_storage_key = c.cover
    from (select distinct on (franchise_slug) franchise_slug, cover_storage_key as cover
            from public.public_catalog_models
           where telegram_preview is null and cover_storage_key is not null
           order by franchise_slug, (piece_type = 'estatueta') desc, image_count desc, id) c
   where c.franchise_slug = f.slug
     and (f.cover_storage_key is null
          or not exists (select 1 from public.public_catalog_models m
                          where m.franchise_slug = f.slug and m.cover_storage_key = f.cover_storage_key));
  update public.public_catalog_categories c set cover_storage_key = f.cover_storage_key
    from (select distinct on (category_slug) category_slug, cover_storage_key
            from public.public_catalog_franchises order by category_slug, model_count desc) f
   where f.category_slug = c.slug and c.cover_storage_key is null;
end;
$fn$;

update public.public_catalog_models set name = name where true;
select public.public_catalog_rebuild();

-- O índice e a função da vitrine antiga saem depois que a nova versão do site
-- estiver no ar (20261226070000).
create index public_catalog_models_browse_idx on public.public_catalog_models
  (character_key, franchise_slug, id) include (image_count, category_slug, piece_type)
  where telegram_preview is null;
create index public_catalog_models_franchise_idx on public.public_catalog_models (franchise_slug, lower(name), id)
  where telegram_preview is null;

-- ------------------------------------------------------------------ leitura
create or replace function public.public_catalog_model_json(m public.public_catalog_models)
returns jsonb language sql stable
as $$
  select jsonb_build_object(
    'id', m.id,
    'slug', m.slug,
    'code', m.code,
    'name', m.name,
    'character_name', m.character_name,
    'piece_type', m.piece_type,
    'variant_name', m.variant_name,
    'collection', m.collection,
    'material', m.material,
    'height_cm', m.height_cm,
    'folder_path', m.folder_path,
    'image_count', m.image_count,
    'gallery_version', m.gallery_version,
    'cover_storage_key', m.cover_storage_key,
    'franchise', m.franchise_name,
    'franchise_slug', m.franchise_slug,
    'category', m.category_name,
    'category_slug', m.category_slug,
    'tags', m.tags
  );
$$;

-- Vitrine: um card por personagem, com formato, ordem e busca por palavras.
create function public.public_catalog_browse(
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
    select m.id, m.character_key, m.franchise_slug, m.piece_type, m.image_count,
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
           min(rank) as rank,
           (array_agg(id order by rank, plain desc, (piece_type = 'estatueta') desc, image_count desc, id))[1] as rep
      from hits where p_type is null or piece_type = p_type group by 1, 2
  ), page as (
    select g.*, row_number() over (
             order by g.rank, case when p_sort = 'az' then 0 else -g.models end, g.character_key, g.franchise_slug) as n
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

-- Versões de um personagem: `p_name` é o nome do personagem.
drop function public.public_catalog_character_models(text, text, integer, text);
create function public.public_catalog_character_models(
  p_name text, p_franchise text default null, p_limit integer default 24, p_cursor text default null,
  p_type text default null
) returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  v_key text := public.public_catalog_normalize(p_name);
  v_cursor jsonb;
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
  with page as (
    select m as model, row_number() over (order by lower(m.name), m.id) as n
      from public.public_catalog_models m
     where m.telegram_preview is null and m.franchise_slug = p_franchise and m.character_key = v_key
       and (p_type is null or m.piece_type = p_type)
       and (v_cursor is null or (lower(m.name), m.id) > (lower(v_cursor ->> 'name'), v_cursor ->> 'id'))
     order by lower(m.name), m.id limit lim + 1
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

-- Todas as séries de uma vez: o seletor da loja filtra na tela.
create or replace function public.public_catalog_franchises(
  p_category text default null, p_query text default null, p_limit integer default 24
) returns jsonb language plpgsql stable
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 1500);
  v_query text := '%' || public.public_catalog_normalize(coalesce(p_query, '')) || '%';
begin
  return (
    with found as (
      select f.* from public.public_catalog_franchises f
       where (p_category is null or f.category_slug = p_category)
         and (p_query is null or f.search_normalized like v_query) and f.model_count > 0
    ), page as (
      select * from found order by model_count desc, lower(name), slug limit lim
    )
    select jsonb_build_object(
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'id', slug, 'label', name, 'count', model_count, 'category', category_slug,
          'cover_storage_key', cover_storage_key) order by model_count desc, lower(name), slug) from page), '[]'::jsonb),
      'truncated', (select count(*) from found) > lim));
end;
$$;

-- --------------------------------------------------------------- permissões
revoke all on private_api.public_catalog_before_organizing, private_api.public_catalog_name_fixes,
  private_api.public_catalog_character_aliases, private_api.public_catalog_series,
  private_api.public_catalog_category_names from public, anon, authenticated;
revoke all on function private_api.public_catalog_words(text), private_api.public_catalog_clean_note(text),
  private_api.public_catalog_organize(public.public_catalog_models) from public, anon, authenticated;
revoke all on function public.public_catalog_rebuild() from public, anon, authenticated;
grant execute on function public.public_catalog_rebuild() to service_role;
revoke all on function public.public_catalog_browse(text, text, text, text, text, integer, integer) from public;
grant execute on function public.public_catalog_browse(text, text, text, text, text, integer, integer)
  to anon, authenticated, service_role;
revoke all on function public.public_catalog_character_models(text, text, integer, text, text) from public;
grant execute on function public.public_catalog_character_models(text, text, integer, text, text)
  to anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
