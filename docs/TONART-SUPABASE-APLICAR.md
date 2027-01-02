# Aplicar as atualizações da Tonart no Supabase

Texto para copiar inteiro e entregar à IA que vai executar. Anexe junto os quatro arquivos `.sql` da lista e `docs/TONART-COMMERCIAL-SETTINGS.sql`.

---

Você vai aplicar quatro atualizações já prontas no banco da Tonart. Não escreva SQL novo além das consultas abaixo e não altere os arquivos.

**Projeto certo:** Supabase, ref `rgsgxrkesreefxttwzlx`. Confirme o ref antes de tudo. Se o seu acesso mostrar outro projeto, pare e avise.

**Arquivos, exatamente nesta ordem** (ficam em `supabase/migrations/`):

1. 20261222180000_tonart_collector_pieces_and_requests.sql
   sha256 f4b41715be51eb88a9f798cad669b6f269f7adc4468a97d910708f71b04f3729
2. 20261222210000_tonart_admin_order_progress_and_catalog.sql
   sha256 364aa40e0cb4bd3b28879fa1203da132662a448191239128fad779e2c02e38df
3. 20261222230000_tonart_collections_calendar.sql
   sha256 7804b2194a8b91cd4ea383b840cdb9c0e45d06084ca49d5fc9ed9fa52e427954
4. 20261223090000_tonart_coins_on_quotes.sql
   sha256 7d4c340c2e795cee676781eb351b9c84f6d80ee05777a863d7d9c6cbb093f35d

O sha256 vale com quebras de linha LF. Se der diferente, veja se o arquivo só mudou para CRLF; se o conteúdo mudou, pare.

**Proibido:**

- mexer em outro projeto, ou recriar, resetar ou restaurar o banco;
- apagar tabelas ou dados de clientes;
- editar os arquivos para "fazer passar", ou pular uma instrução que falhou;
- ligar `coins_quotes_enabled`, `tonart_extra_commerce_enabled` ou `tonart_collection_commerce_enabled`;
- escrever senha, token ou chave `service_role` na conversa, em arquivo ou em commit;
- fazer commit, push ou deploy.

## Passo 1: conferir, sem alterar nada

Confirme que existe backup recente do banco. Se não existir, gere um antes de seguir e guarde fora do repositório, porque ele tem dados de clientes.

Liste as migrations registradas no banco e compare com a pasta `supabase/migrations/`. Depois rode:

```sql
select 'projeto: ' || current_database() as item, to_jsonb(now()) as valor
union all
select 'objetos que faltam', coalesce(jsonb_agg(n), '[]') from unnest(array[
  'public.quotes','public.quote_payments','public.payment_links','public.tonecos_coin_entries',
  'public.system_settings','public.collections','public.subscription_plans','public.subscriptions',
  'public.subscription_deliveries','public.user_notifications','public.public_catalog_models']) n
  where to_regclass(n) is null
union all
select 'funções que faltam', coalesce(jsonb_agg(n), '[]') from unnest(array[
  'private_api.is_current_admin()',
  'private_api.tonecos_coin_bonus_expires_at(timestamptz)',
  'private_api.tonecos_coin_lot_balances(uuid,timestamptz,uuid)',
  'private_api.tonecos_coin_wallet_totals(uuid,timestamptz)',
  'private_api.apply_tonecos_coins_to_quote(uuid,integer)',
  'private_api.admin_send_payment_link(uuid,numeric,text,text,text,text)',
  'public.admin_release_preorder_final_payment(uuid)',
  'private_api.admin_register_preorder_manual_payment(uuid,text,numeric)',
  'private_api.submit_tonart_extra_order_for_current_user(uuid,numeric,uuid,text,text)']) n
  where to_regprocedure(n) is null
union all
select 'já aplicado das quatro (deve ser vazio)', coalesce(jsonb_agg(n), '[]') from unnest(array[
  'public.collector_pieces','public.order_progress','public.collection_models']) n
  where to_regclass(n) is not null
union all
select 'regras gravadas', coalesce(jsonb_object_agg(key, value), '{}') from public.system_settings
  where key like 'coins\_%' or key like 'deposit\_tier\_%' or key like 'tonart\_%\_commerce\_enabled'
union all
select 'política de leitura pública', coalesce(jsonb_agg(qual), '[]') from pg_policies
  where schemaname = 'public' and tablename = 'system_settings' and policyname = 'tonart_system_settings_public_allowlist'
union all
select 'contagens', jsonb_build_object('pedidos', (select count(*) from public.quotes),
  'pagamentos', (select count(*) from public.quote_payments),
  'coins', (select count(*) from public.tonecos_coin_entries),
  'modelos', (select count(*) from public.public_catalog_models));
```

**Pare e me mostre o resultado, sem aplicar nada, se:**

- faltar algum objeto ou função;
- algum item das quatro já existir;
- houver migration anterior a `20261222180000` ainda não aplicada;
- a política de leitura pública tiver alguma chave que não esteja na lista do arquivo 1 (ele substitui essa lista).

Se tudo estiver certo, me mostre o resultado e espere eu responder "pode aplicar".

## Passo 2: testar em uma cópia

Se o plano permitir, crie uma branch do Supabase ou use um projeto de teste com o mesmo esquema, aplique os quatro arquivos lá e rode o passo 4. Se houver custo, pergunte antes. Se não for possível, diga isso claramente e só siga com o meu aceite.

## Passo 3: aplicar em produção

1. Aplique um arquivo por vez, na ordem, com o conteúdo completo. Cada um tem `begin` e `commit`: ou entra inteiro, ou não entra nada.
2. Registre cada um no histórico de migrations com a versão do nome do arquivo. Com a CLI, rode antes `supabase db push --dry-run`: ele deve listar só estes quatro.
3. Se um arquivo der erro, pare. Não tente os seguintes. Copie a mensagem de erro completa.
4. Regras comerciais: se no passo 1 não havia nenhuma chave `deposit_tier_*` nem `coins_*`, execute `TONART-COMMERCIAL-SETTINGS.sql` inteiro. Se já havia alguma, não execute, porque ele sobrescreve; me mostre os valores e eu decido.

## Passo 4: conferir o resultado

```sql
select 'tabelas novas que faltam' as item, coalesce(jsonb_agg(n), '[]') as valor from unnest(array[
  'public.collector_pieces','public.order_progress','public.collection_models']) n where to_regclass(n) is null
union all
select 'funções novas que faltam', coalesce(jsonb_agg(n), '[]') from unnest(array[
  'public.public_collections()','public.admin_collections()',
  'public.admin_set_order_progress(uuid,text,text,text)',
  'public.admin_grant_order_cashback(uuid,numeric)',
  'public.remove_tonecos_coins_from_quote(uuid)']) n where to_regprocedure(n) is null
union all
select 'uso de Coins (deve ser "false")', to_jsonb(value) from public.system_settings where key = 'coins_quotes_enabled'
union all
select 'cobranças ajustadas (deve ser 3)', to_jsonb(count(*)) from unnest(array[
  'private_api.admin_send_payment_link(uuid,numeric,text,text,text,text)',
  'public.admin_release_preorder_final_payment(uuid)',
  'private_api.admin_register_preorder_manual_payment(uuid,text,numeric)']) n
  where pg_get_functiondef(to_regprocedure(n)) like '%quote_coins_paid%'
union all
select 'visitante consegue executar função de admin (deve ser false)',
  to_jsonb(has_function_privilege('anon', 'public.admin_grant_order_cashback(uuid,numeric)', 'execute'))
union all
select 'tabelas novas sem RLS (deve ser vazio)', coalesce(jsonb_agg(c.relname), '[]') from pg_class c
  where c.oid in (to_regclass('public.collector_pieces'), to_regclass('public.order_progress'), to_regclass('public.collection_models'))
    and not c.relrowsecurity
union all
select 'contagens', jsonb_build_object('pedidos', (select count(*) from public.quotes),
  'pagamentos', (select count(*) from public.quote_payments),
  'coins', (select count(*) from public.tonecos_coin_entries),
  'modelos', (select count(*) from public.public_catalog_models));
```

As contagens precisam ser iguais às do passo 1. Rode também o verificador de segurança do Supabase e separe só os avisos que surgiram agora.

## Passo 5: relatório

Responda em português com: ref do projeto; data do backup; o que foi aplicado e registrado; resultado dos passos 1 e 4; se houve teste em cópia; se as regras comerciais foram gravadas; avisos novos de segurança; e qualquer coisa que não foi feita. Não diga que funcionou sem mostrar o resultado da consulta.

Se algo der errado depois de aplicar, não tente desfazer apagando tabelas. Pare e me avise.
