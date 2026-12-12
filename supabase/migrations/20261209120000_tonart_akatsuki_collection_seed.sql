-- Fase 8 (TONART) — seed da coleção Akatsuki para a Minha Conta.
--
-- NÃO APLICADO por nenhum agente. Só com ordem do dono, via Supabase
-- SQL Editor ou `supabase db push`.
--
-- Por que só a coleção, sem os 12 personagens: os nomes dos 12
-- personagens são curadoria da Tonecos e não constam do repo nem do
-- briefing — inventar os nomes no seed seria inventar dado. Os
-- personagens devem ser criados no admin (tabela `characters` +
-- `collection_characters`), com `is_catalog = true`, para o cliente
-- conseguir ler o progresso: o RLS de `collection_characters` só
-- deixa o cliente ver as linhas com `is_catalog = true`.
--
-- Pré-requisitos para `listMyCollectionProgress("akatsuki")` devolver
-- um número (em vez de `null` = "a confirmar"):
-- 1. esta linha existir, com `is_active = true` e `status = 'active'`
--    (o RLS `collections_select_public` só mostra coleções assim);
-- 2. os 12 personagens em `collection_characters` com
--    `is_catalog = true`;
-- 3. entregas com `status = 'delivered'` e `collection_character_id`
--    preenchido em `subscription_deliveries` e/ou
--    `standalone_purchases` (entregas antigas sem
--    `collection_character_id` não entram na conta).
--
-- Idempotente: se a coleção já existir com o slug `akatsuki`, nada
-- muda (o `on conflict do nothing` preserva a linha do admin).

insert into public.collections
  (name, slug, description, is_active, status, total_characters)
values (
  'Akatsuki',
  'akatsuki',
  'Coleção Akatsuki — escala 1/10, 12 personagens, curadoria TONART.',
  true,
  'active',
  12
)
on conflict (slug) do nothing;
