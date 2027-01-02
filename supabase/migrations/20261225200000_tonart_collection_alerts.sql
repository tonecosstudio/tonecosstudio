-- Avisos de coleção que faltavam, na mesma fila dos avisos de pedido.
--
-- 1. Cliente pediu uma assinatura: a equipe recebe e-mail, como já recebe de
--    pedido avulso. Antes só aparecia no painel.
-- 2. Coleção abriu: quem tocou em "Quero ser avisado" recebe e-mail além do
--    aviso na conta.
--
-- Falha de aviso nunca desfaz o pedido do cliente.
begin;

create function private_api.notify_collection_request()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
declare
  v_name text;
begin
  select coalesce(nullif(btrim(full_name), ''), email) into v_name from public.profiles where id = new.user_id;
  perform private_api.queue_order_email(a.user_id, a.email, 'team_collection',
      left('Assinatura nova: ' || new.collection_name, 160),
      coalesce(v_name, 'Um cliente') || ' pediu '
        || case when new.pieces = 1 then '1 peça' else new.pieces || ' peças' end || ', '
        || case when new.payment_mode = 'monthly' and new.pieces > 1
                then new.pieces || 'x de ' || private_api.money_br(round(new.shown_total / new.pieces, 2))
                else private_api.money_br(new.shown_total) || ' de uma vez' end
        || '. Combine o pagamento com o cliente e confirme a assinatura no painel.',
      '/painel/registros', 'Abrir no painel')
     from private_api.tonart_admin_alert_recipients() a;
  return null;
exception when others then
  raise warning 'notify_collection_request: %', sqlerrm;
  return null;
end;
$fn$;
revoke all on function private_api.notify_collection_request() from public, anon, authenticated;

create trigger notify_collection_request
  after insert on public.collection_requests
  for each row execute function private_api.notify_collection_request();

create or replace function private_api.email_user_notification()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  perform private_api.queue_order_email(p.id, p.email, new.type, new.title, new.message, new.action_url,
      case new.type when 'order_quote' then 'Ver o orçamento'
                    when 'order_charge' then 'Pagar o pedido'
                    when 'order_voucher' then 'Enviar o comprovante'
                    when 'collector_pieces' then 'Ver minhas peças'
                    when 'collection_started' then 'Ver minha coleção'
                    when 'collection_delivery' then 'Ver minha coleção'
                    when 'collection_open' then 'Ver a coleção'
                    else 'Acompanhar o pedido' end)
     from public.profiles p where p.id = new.user_id;
  return null;
exception when others then
  raise warning 'email_user_notification: %', sqlerrm;
  return null;
end;
$fn$;

drop trigger email_user_notification on public.user_notifications;
create trigger email_user_notification
  after insert on public.user_notifications for each row
  when (new.type in ('order_quote', 'order_charge', 'order_voucher', 'order_payment', 'order_progress',
                     'collector_pieces', 'collection_started', 'collection_delivery', 'collection_open'))
  execute function private_api.email_user_notification();

commit;
