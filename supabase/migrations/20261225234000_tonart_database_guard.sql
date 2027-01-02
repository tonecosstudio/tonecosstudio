-- Guarda do plano grátis: avisa a equipe antes de o banco encher (500 MB por
-- projeto) e apaga o histórico antigo do agendador, que só cresce.
--
-- Roda uma vez por dia. O e-mail sai a partir de 400 MB, no máximo um a cada
-- sete dias, pela mesma fila dos avisos de pedido.
begin;

create function private_api.guard_database_size(
  p_bytes bigint default pg_catalog.pg_database_size(pg_catalog.current_database())
) returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_mb integer := p_bytes / 1048576;
begin
  delete from cron.job_run_details where end_time < now() - interval '14 days';
  if v_mb < 400 or exists (
    select 1 from private_api.order_emails
     where type = 'team_database' and created_at > now() - interval '7 days') then
    return;
  end if;
  perform private_api.queue_order_email(a.user_id, a.email, 'team_database',
      'O banco da loja está com ' || v_mb || ' de 500 MB',
      'Se passar de 500 MB, o site pode parar. Libere espaço antes de colocar mais modelos no catálogo.',
      '/painel', 'Abrir o painel')
     from private_api.tonart_admin_alert_recipients() a;
end;
$fn$;
revoke all on function private_api.guard_database_size(bigint) from public, anon, authenticated;

select cron.schedule('tonart-database-guard', '17 11 * * *', 'select private_api.guard_database_size()');

commit;
