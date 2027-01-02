-- Avisos de pedido: sininho do site e e-mail, a partir do mesmo registro.
--
-- 1. Mudou o pedido: o gatilho em public.quotes grava o aviso do cliente em
--    public.user_notifications (o sininho) ou põe na fila o aviso da equipe.
-- 2. Aviso de pedido gravado: vira uma linha em private_api.order_emails, que é
--    fila e registro desses envios. public.email_delivery_logs não serve de fila:
--    clientes podem gravar nela, e daria para enviar qualquer texto pela Tonart.
-- 3. A Edge Function tonart-order-emails envia as linhas pendentes. Ela não
--    recebe conteúdo de quem chama, então chamá-la de fora não envia nada novo.
--
-- Falha de e-mail nunca desfaz um pedido, um pagamento ou uma etapa.
begin;

create extension if not exists pg_net;
create extension if not exists pg_cron;

create table private_api.order_emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  recipient_email text not null,
  type text not null,
  title text not null,
  message text not null,
  path text not null check (path ~ '^/[^/]'),
  button text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts integer not null default 0,
  provider_message_id text,
  error_message text,
  created_at timestamptz not null default now(),
  attempted_at timestamptz,
  sent_at timestamptz
);
create index order_emails_pending_idx on private_api.order_emails (created_at) where status = 'pending';
create index order_emails_user_idx on private_api.order_emails (user_id);
alter table private_api.order_emails enable row level security;
revoke all on private_api.order_emails from public, anon, authenticated;

create function private_api.queue_order_email(
  p_user_id uuid, p_email text, p_type text, p_title text, p_message text, p_path text, p_button text
) returns void language sql security definer set search_path = ''
as $fn$
  insert into private_api.order_emails (user_id, recipient_email, type, title, message, path, button)
  select p_user_id, lower(btrim(p_email)), p_type, p_title, coalesce(p_message, ''), p_path, p_button
   where btrim(coalesce(p_email, '')) <> '';
$fn$;

-- "Hulk Gigante" ou "Hulk Gigante e mais 2".
create function private_api.quote_title(p_models jsonb)
returns text language sql stable security definer set search_path = ''
as $fn$
  select left(coalesce(m.name, initcap(replace(p_models->0->>'slug', '-', ' '))), 100)
         || case when jsonb_array_length(p_models) > 1
                 then ' e mais ' || (jsonb_array_length(p_models) - 1) else '' end
    from (select 1) one
    left join public.public_catalog_models m on m.slug = p_models->0->>'slug';
$fn$;

create function private_api.money_br(p_amount numeric)
returns text language sql immutable set search_path = ''
as $fn$
  select 'R$ ' || replace(translate(to_char(p_amount, 'FM999,999,990.00'), ',.', '.,'), ',00', '');
$fn$;

create function private_api.notify_quote_change()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
declare
  v_by_customer boolean := coalesce((select auth.uid()) = new.user_id, false);
  v_piece text := private_api.quote_title(new.requested_catalog_models);
  v_type text;
  v_title text;
  v_message text;
begin
  -- O que o cliente fez interessa à equipe.
  if tg_op = 'INSERT' then
    v_title := 'Pedido novo: ' || v_piece;
    v_message := 'Responda com valor e prazo pelo painel.';
  elsif new.payment_status = 'under_review'
        and new.payment_voucher_path is distinct from old.payment_voucher_path then
    v_title := 'Comprovante para conferir: ' || v_piece;
    v_message := 'O cliente enviou o comprovante. Confira o valor na conta antes de confirmar.';
  end if;
  if v_title is not null then
    perform private_api.queue_order_email(a.user_id, a.email, 'team_order', left(v_title, 160), v_message,
                                          '/painel/pedidos/' || new.id, 'Abrir no painel')
       from private_api.tonart_admin_alert_recipients() a;
    return null;
  end if;

  -- O que a loja fez interessa ao cliente.
  if v_by_customer then
    return null;
  end if;
  if new.payment_status in ('deposit_paid', 'fully_paid')
     and new.payment_status is distinct from old.payment_status
     and new.payment_voucher_rejection_reason is null then
    v_type := 'order_payment';
    v_title := case when new.payment_status = 'deposit_paid' then 'Recebemos sua entrada' else 'Pagamento confirmado' end;
    v_message := v_piece || ' já pode ' || case when new.payment_status = 'deposit_paid'
      then 'entrar em produção. O restante só é cobrado quando ela ficar pronta.'
      else 'seguir. Acompanhe cada etapa na sua conta.' end;
  elsif new.payment_voucher_rejection_reason is not null
        and new.payment_voucher_rejection_reason is distinct from old.payment_voucher_rejection_reason then
    v_type := 'order_voucher';
    v_title := 'Envie o comprovante de novo';
    v_message := 'Não conseguimos confirmar o pagamento de ' || v_piece || '. Motivo: ' || new.payment_voucher_rejection_reason;
  elsif new.payment_link_sent_at is distinct from old.payment_link_sent_at
        and new.payment_link_sent_at is not null then
    v_type := 'order_charge';
    v_title := 'Já dá para pagar: ' || v_piece;
    v_message := 'Os dados para pagar estão no seu pedido. Depois, envie o comprovante por lá mesmo.';
  elsif new.status = 'answered' and new.total_amount is not null
        and (old.status is distinct from 'answered' or old.total_amount is distinct from new.total_amount) then
    v_type := 'order_quote';
    v_title := case when old.status = 'answered' then 'O valor do seu pedido mudou' else 'Seu orçamento chegou' end;
    v_message := v_piece || ' fica por ' || private_api.money_br(new.total_amount) || '. Veja o prazo e a resposta completa no pedido.';
  end if;
  if v_type is not null then
    insert into public.user_notifications (user_id, type, title, message, action_url, related_id, related_type)
    values (new.user_id, v_type, left(v_title, 160), left(v_message, 1000),
            '/minha-conta/pedidos/' || new.id, new.id, 'quote');
  end if;
  return null;
exception when others then
  raise warning 'notify_quote_change: %', sqlerrm;
  return null;
end;
$fn$;

create trigger notify_quote_change
  after insert or update of status, total_amount, payment_status, payment_link_sent_at,
    payment_voucher_path, payment_voucher_rejection_reason on public.quotes
  for each row execute function private_api.notify_quote_change();

create function private_api.email_user_notification()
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
                    else 'Acompanhar o pedido' end)
     from public.profiles p where p.id = new.user_id;
  return null;
exception when others then
  raise warning 'email_user_notification: %', sqlerrm;
  return null;
end;
$fn$;

create trigger email_user_notification
  after insert on public.user_notifications for each row
  when (new.type in ('order_quote', 'order_charge', 'order_voucher', 'order_payment', 'order_progress',
                     'collector_pieces', 'collection_started', 'collection_delivery'))
  execute function private_api.email_user_notification();

-- A chamada só sai depois que a transação do pedido termina (pg_net).
create function private_api.send_order_emails()
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if exists (select 1 from private_api.order_emails where status = 'pending') then
    perform net.http_post(
      url := 'https://rgsgxrkesreefxttwzlx.supabase.co/functions/v1/tonart-order-emails',
      body := '{}'::jsonb, timeout_milliseconds := 30000);
  end if;
end;
$fn$;

create function private_api.send_order_emails_on_queue()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  perform private_api.send_order_emails();
  return null;
exception when others then
  raise warning 'send_order_emails: %', sqlerrm;
  return null;
end;
$fn$;

create trigger send_order_emails_on_queue
  after insert on private_api.order_emails
  for each statement execute function private_api.send_order_emails_on_queue();

-- Tenta de novo o que falhou.
select cron.schedule('tonart-order-emails', '*/10 * * * *', 'select private_api.send_order_emails()');

-- Reserva as próximas linhas. Quem já foi tentado só volta depois de 5 minutos.
create function public.claim_order_emails(p_limit integer default 20)
returns table (id uuid, recipient_email text, title text, message text, path text, button text)
language sql security definer set search_path = ''
as $fn$
  update private_api.order_emails e
     set attempts = e.attempts + 1, attempted_at = now()
   where e.id in (
     select q.id from private_api.order_emails q
      where q.status = 'pending'
        and (q.attempted_at is null or q.attempted_at < now() - interval '5 minutes')
      order by q.created_at limit least(greatest(p_limit, 1), 50)
      for update skip locked)
  returning e.id, e.recipient_email, e.title, e.message, e.path, e.button;
$fn$;

-- Sem erro, foi enviado. Com erro, desiste na quinta tentativa.
create function public.finish_order_email(p_id uuid, p_provider_message_id text default null, p_error text default null)
returns void language sql security definer set search_path = ''
as $fn$
  update private_api.order_emails
     set status = case when p_error is null then 'sent' when attempts >= 5 then 'failed' else 'pending' end,
         sent_at = case when p_error is null then now() end,
         provider_message_id = left(p_provider_message_id, 255),
         error_message = left(p_error, 500)
   where id = p_id and status = 'pending';
$fn$;

revoke all on function private_api.queue_order_email(uuid, text, text, text, text, text, text),
  private_api.quote_title(jsonb), private_api.money_br(numeric), private_api.notify_quote_change(),
  private_api.email_user_notification(), private_api.send_order_emails(),
  private_api.send_order_emails_on_queue(), public.claim_order_emails(integer),
  public.finish_order_email(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.claim_order_emails(integer), public.finish_order_email(uuid, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
