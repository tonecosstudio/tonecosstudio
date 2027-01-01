-- Cópia de segurança diária, fora do Supabase: o plano grátis não faz nenhuma.
--
-- 1. O agendador cria um código de uso único, que vale 5 minutos, e manda só para
--    o site oficial (`/copia-diaria`, em cloudflare/daily-backup.mjs).
-- 2. O site troca o código pela cópia, guarda no cofre fechado da Cloudflare e
--    confirma o tamanho. Sem código válido, ninguém recebe nada.
-- 3. Se ficar 50 horas sem cópia, a equipe recebe um e-mail.
--
-- Não há segredo para guardar nos dois lados. A visita diária do site também
-- ajuda o projeto grátis a não ser pausado por falta de uso.
begin;

create table private_api.backup_runs (
  id bigint generated always as identity primary key,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  taken_at timestamptz,
  stored_at timestamptz,
  bytes integer
);
alter table private_api.backup_runs enable row level security;
revoke all on private_api.backup_runs from public, anon, authenticated;

-- O conteúdo da cópia, num lugar só: painel e cópia diária levam o mesmo.
create function private_api.backup_content()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_table text;
  v_rows jsonb;
  v_tables jsonb := '{}'::jsonb;
begin
  foreach v_table in array array[
    'public.profiles', 'public.quotes', 'public.quote_events', 'public.order_progress',
    'public.payment_files', 'public.customer_notes', 'public.tonart_quote_requests',
    'public.collector_pieces', 'public.piece_claims', 'public.piece_claim_items',
    'public.tonecos_coin_entries', 'public.collection_interest', 'public.collection_requests',
    'public.collection_models', 'public.public_catalog_overrides', 'public.public_catalog_hidden',
    'public.public_catalog_featured', 'private_api.online_payments', 'private_api.tonart_legal_acceptances', 'public.collections',
    'public.system_settings', 'public.subscription_plans', 'public.subscriptions',
    'public.subscription_deliveries', 'public.tonart_commercial_offers',
    'public.manual_payments', 'public.quote_payments', 'public.bonus_pieces',
    'public.past_customers', 'public.past_orders'
  ] loop
    if to_regclass(v_table) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from %s t',
                     to_regclass(v_table)) into v_rows;
      v_tables := v_tables || jsonb_build_object(split_part(v_table, '.', 2), v_rows);
    end if;
  end loop;
  return jsonb_build_object('generated_at', now(), 'tables', v_tables);
end;
$fn$;

create or replace function public.admin_backup()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return private_api.backup_content();
end;
$fn$;

create function private_api.token_hash(p_token uuid)
returns bytea language sql immutable set search_path = ''
as $fn$ select pg_catalog.sha256(pg_catalog.convert_to(p_token::text, 'UTF8')); $fn$;

create function private_api.start_daily_backup()
returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_token uuid := pg_catalog.gen_random_uuid();
begin
  -- As outras chamadas do dia só servem para tentar de novo.
  if exists (select 1 from private_api.backup_runs where stored_at > now() - interval '20 hours') then
    return;
  end if;
  if exists (select 1 from private_api.backup_runs where created_at < now() - interval '50 hours')
     and not exists (select 1 from private_api.backup_runs where stored_at > now() - interval '50 hours')
     and not exists (select 1 from private_api.order_emails
                      where type = 'team_backup' and created_at > now() - interval '3 days') then
    perform private_api.queue_order_email(a.user_id, a.email, 'team_backup',
        'A cópia de segurança da loja parou',
        'Faz mais de dois dias que a cópia automática não é guardada. Até resolver, baixe uma cópia pelo painel, em Regras.',
        '/painel/regras', 'Baixar cópia')
       from private_api.tonart_admin_alert_recipients() a;
  end if;
  delete from private_api.backup_runs where created_at < now() - interval '90 days';
  insert into private_api.backup_runs (token_hash) values (private_api.token_hash(v_token));
  perform net.http_post(
    url := 'https://tonartstudio.com.br/copia-diaria',
    body := jsonb_build_object('token', v_token), timeout_milliseconds := 60000);
end;
$fn$;

-- Chamada pelo site com a chave pública. O código é a única porta: vale uma vez.
create function public.take_daily_backup(p_token uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $fn$
begin
  update private_api.backup_runs set taken_at = now()
   where token_hash = private_api.token_hash(p_token)
     and taken_at is null and created_at > now() - interval '5 minutes';
  if not found then
    raise exception 'BACKUP_TOKEN_INVALID' using errcode = '42501';
  end if;
  return private_api.backup_content();
end;
$fn$;

create function public.finish_daily_backup(p_token uuid, p_bytes integer)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  update private_api.backup_runs set stored_at = now(), bytes = p_bytes
   where token_hash = private_api.token_hash(p_token)
     and taken_at is not null and stored_at is null and created_at > now() - interval '10 minutes';
  if not found then
    raise exception 'BACKUP_TOKEN_INVALID' using errcode = '42501';
  end if;
end;
$fn$;

revoke all on function private_api.backup_content(), private_api.token_hash(uuid),
  private_api.start_daily_backup(), public.take_daily_backup(uuid),
  public.finish_daily_backup(uuid, integer) from public, anon, authenticated;
grant execute on function public.take_daily_backup(uuid), public.finish_daily_backup(uuid, integer) to anon;

-- 3h40 em Salvador, com duas novas tentativas se falhar.
select cron.schedule('tonart-daily-backup', '40 6,7,8 * * *', 'select private_api.start_daily_backup()');

notify pgrst, 'reload schema';
commit;
