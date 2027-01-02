-- E-mails com o que importa (dono, 02/01/2027: "achei fraco esse email").
--
-- O aviso continua com título, frase e botão. Na hora de sair, o banco junta os
-- dados do pedido ou da assinatura que está no endereço do botão: quem é o
-- cliente, a peça, quanto entrou e quanto falta. Nada fica copiado na fila.
--
-- 1. Os avisos de coleção passam a levar a assinatura no endereço.
-- 2. O título do pagamento diz quem pagou e quanto.
-- 3. Se os dados não puderem ser lidos, o e-mail sai como antes.
begin;

create function private_api.month_name_br(p_date date)
returns text language sql immutable set search_path = ''
as $fn$
  select (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro',
                'novembro','dezembro'])[extract(month from p_date)::integer] || ' de ' || extract(year from p_date)::integer;
$fn$;

create function private_api.customer_name(p_user_id uuid)
returns text language sql stable security definer set search_path = ''
as $fn$
  select coalesce((select coalesce(nullif(btrim(full_name), ''), email) from public.profiles where id = p_user_id), 'Cliente');
$fn$;

-- Só para a equipe: como falar com o cliente e para onde vai.
create function private_api.customer_rows(p_user_id uuid, p_whatsapp text default null)
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select jsonb_build_array(
      jsonb_build_array('Cliente', nullif(btrim(p.full_name), '')),
      jsonb_build_array('E-mail', p.email),
      jsonb_build_array('WhatsApp', coalesce(nullif(btrim(p_whatsapp), ''), nullif(btrim(p.whatsapp), ''))),
      jsonb_build_array('Cidade', nullif(concat_ws('/', nullif(btrim(p.delivery_address->>'city'), ''),
                                                        nullif(btrim(p.delivery_address->>'state'), '')), '')))
    from public.profiles p where p.id = p_user_id;
$fn$;

create function private_api.quote_email_details(p_quote_id uuid, p_team boolean, p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  q public.quotes%rowtype;
  v_paid numeric;
  v_left numeric;
  v_cover text;
  v_progress public.order_progress%rowtype;
begin
  select * into q from public.quotes where id = p_quote_id and (p_team or user_id = p_user_id);
  if not found then return null; end if;
  select m.cover_storage_key into v_cover from public.public_catalog_models m
   where m.slug = q.requested_catalog_models->0->>'slug' and m.telegram_preview is null;
  select * into v_progress from public.order_progress where quote_id = q.id;
  v_paid := greatest(case q.payment_status when 'fully_paid' then q.total_amount
                                           when 'deposit_paid' then q.deposit_amount else 0 end, 0);
  v_left := case when q.payment_status is distinct from 'refunded' then q.total_amount - v_paid end;
  return jsonb_build_object(
    'replyTo', case when p_team then (select email from public.profiles where id = q.user_id) end,
    'card', jsonb_build_object('image', v_cover, 'title', private_api.quote_title(q.requested_catalog_models),
      'text', concat_ws(', ',
        case when q.desired_scale = 'a definir' then 'Tamanho a combinar' else nullif(btrim(q.desired_scale), '') end,
        case q.finishing when 'pintado' then 'pintada à mão' when 'sem pintura' then 'sem pintura' end)),
    'rows', case when p_team then private_api.customer_rows(q.user_id, q.customer_whatsapp) else '[]'::jsonb end
      || jsonb_build_array(
        jsonb_build_array('Recado do cliente', case when p_team and q.status = 'pending' then left(nullif(btrim(q.notes), ''), 300) end),
        jsonb_build_array('Valor do pedido', private_api.money_br(q.total_amount)),
        jsonb_build_array('Entrada para reservar', case when v_paid = 0 and q.deposit_amount < q.total_amount
                                                             and q.payment_status is distinct from 'refunded'
                                                        then private_api.money_br(q.deposit_amount) end),
        jsonb_build_array('Já pago', case when v_paid > 0 then private_api.money_br(v_paid) end),
        jsonb_build_array('Falta pagar', case when v_paid > 0 and v_left > 0 then private_api.money_br(v_left) end),
        jsonb_build_array('Devolvido', case when q.refunded_amount > 0 then private_api.money_br(q.refunded_amount) end),
        jsonb_build_array('Rastreio', case when v_progress.stage = 'shipped'
          then nullif(concat_ws(' ', v_progress.tracking_carrier, v_progress.tracking_code), '') end)));
end;
$fn$;

create function private_api.collection_email_details(p_subscription_id uuid, p_team boolean, p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  s public.subscriptions%rowtype;
  v_name text;
  v_pieces integer;
  v_done integer;
  v_recurring boolean;
  v_item jsonb;
  v_next public.subscription_deliveries%rowtype;
  v_back numeric;
begin
  select * into s from public.subscriptions where id = p_subscription_id and (p_team or user_id = p_user_id);
  if not found then return null; end if;
  select name into v_name from public.collections where id = s.collection_id;
  select count(*), count(paid_at) into v_pieces, v_done from public.subscription_deliveries
   where subscription_id = s.id and status::text <> 'cancelled';
  select exists (select 1 from private_api.collection_plans
                  where subscription_id = s.id and status = 'active' and recurring) into v_recurring;
  -- Personagem surpresa só aparece para a equipe.
  select d.* into v_next from public.subscription_deliveries d
   where d.subscription_id = s.id and d.status::text in ('scheduled', 'in_production', 'shipped')
     and (d.paid_at is not null or not p_team)
   order by d.delivery_number limit 1;
  select private_api.collection_item_json(i, p_team) into v_item
    from public.collection_models i where i.id = v_next.collection_model_id;
  select coalesce(sum(r.amount), 0) into v_back
    from private_api.order_refunds r join private_api.collection_charges c on c.id = r.collection_charge_id
   where c.subscription_id = s.id and r.status = 'succeeded';
  return jsonb_build_object(
    'replyTo', case when p_team then (select email from public.profiles where id = s.user_id) end,
    'card', case when v_item is not null then jsonb_build_object('image', v_item->>'coverStorageKey',
      'title', coalesce(v_item->>'name', 'Personagem surpresa'),
      'text', case v_next.status::text when 'shipped' then 'A caminho' when 'in_production' then 'Em produção'
        else (case when p_team then 'Próxima peça a produzir, ' else 'Sua próxima peça, ' end)
             || private_api.month_name_br(v_next.delivery_date) end) end,
    'progress', case when v_pieces > 1 then jsonb_build_object('done', v_done, 'total', v_pieces,
      'text', v_done || ' de ' || v_pieces || case when s.collection_payment_mode = 'monthly' then ' parcelas pagas' else ' peças pagas' end) end,
    'rows', case when p_team then private_api.customer_rows(s.user_id) else '[]'::jsonb end
      || jsonb_build_array(
        jsonb_build_array('Coleção', v_name),
        jsonb_build_array(case when p_team then 'Já recebido' else 'Já pago' end,
                          case when s.total_paid > 0 then private_api.money_br(s.total_paid) end),
        jsonb_build_array(case when p_team then 'Falta receber' else 'Falta pagar' end,
                          case when s.collection_total > coalesce(s.total_paid, 0) and v_done < v_pieces
                               then private_api.money_br(s.collection_total - coalesce(s.total_paid, 0)) end),
        jsonb_build_array('Devolvido', case when v_back > 0 then private_api.money_br(v_back) end),
        jsonb_build_array('Rastreio', case when v_next.status::text = 'shipped' then nullif(btrim(v_next.tracking_code), '') end),
        jsonb_build_array('Próxima cobrança', case when v_recurring and v_done < v_pieces then 'Automática, uma por mês' end)));
end;
$fn$;

create function private_api.request_email_details(p_request_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select jsonb_build_object(
    'replyTo', (select email from public.profiles where id = r.user_id),
    'rows', private_api.customer_rows(r.user_id) || jsonb_build_array(
      jsonb_build_array('Coleção', r.collection_name),
      jsonb_build_array('Peças', r.pieces::text),
      jsonb_build_array('Pagamento', case when r.payment_mode = 'monthly' and r.pieces > 1
        then r.pieces || 'x de ' || private_api.money_br(round(r.shown_total / r.pieces, 2)) else 'De uma vez' end),
      jsonb_build_array('Total sem frete', private_api.money_br(r.shown_total))))
    from public.collection_requests r where r.id = p_request_id;
$fn$;

-- `p_user_id` é quem recebe: cliente só vê o que é dele.
create function private_api.order_email_details(p_type text, p_path text, p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_team boolean := p_type like 'team\_%';
  v_id uuid := substring(p_path from '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')::uuid;
begin
  return case
    when v_id is null then null
    when p_path like '%/pedidos/%' then private_api.quote_email_details(v_id, v_team, p_user_id)
    when p_path like '%?assinatura=%' then private_api.collection_email_details(v_id, v_team, p_user_id)
    when v_team and p_path like '%?pedido=%' then private_api.request_email_details(v_id) end;
exception when others then
  raise warning 'order_email_details: %', sqlerrm;
  return null;
end;
$fn$;

drop function public.claim_order_emails(integer);
create function public.claim_order_emails(p_limit integer default 20)
returns table (id uuid, recipient_email text, title text, message text, path text, button text, details jsonb)
language sql security definer set search_path = ''
as $fn$
  with claimed as (
    update private_api.order_emails e
       set attempts = e.attempts + 1, attempted_at = now()
     where e.id in (
       select q.id from private_api.order_emails q
        where q.status = 'pending'
          and (q.attempted_at is null or q.attempted_at < now() - interval '5 minutes')
        order by q.created_at limit least(greatest(p_limit, 1), 50)
        for update skip locked)
    returning e.*)
  select c.id, c.recipient_email, c.title, c.message, c.path, c.button,
         private_api.order_email_details(c.type, c.path, c.user_id)
    from claimed c;
$fn$;

-- Troca trechos de uma função que já existe e para se o trecho mudou.
create function pg_temp.patch(p_function regprocedure, variadic p_pairs text[])
returns void language plpgsql as $fn$
declare
  v_def text := pg_get_functiondef(p_function);
begin
  for n in 1 .. cardinality(p_pairs) by 2 loop
    if position(p_pairs[n] in v_def) = 0 then
      raise exception '% mudou: %', p_function, p_pairs[n];
    end if;
    v_def := replace(v_def, p_pairs[n], p_pairs[n + 1]);
  end loop;
  execute v_def;
end;
$fn$;

do $do$
begin
  perform pg_temp.patch('public.settle_collection_charge(uuid,text,text,bigint,text,boolean)',
  $a$'/minha-conta/colecoes')$a$, $b$'/minha-conta/colecoes?assinatura=' || v_row.id)$b$,
  $a$'/painel/colecoes', 'Abrir no painel'$a$, $b$'/painel/colecoes?assinatura=' || v_row.id, 'Abrir no painel'$b$,
  $a$case when v_problem is null then 'Coleção paga: ' else$a$,
  $b$case when v_problem is null then private_api.customer_name(v_row.user_id) || ' pagou '
                                       || private_api.money_br(p_amount_cents / 100.0) || ': ' else$b$,
  $a$private_api.money_br(p_amount_cents / 100.0) || case v_plan.method when 'pix' then ' no Pix. ' else ' no cartão. ' end$a$,
  $b$case when v_problem is null then 'O pagamento entrou' else private_api.money_br(p_amount_cents / 100.0) end
        || case v_plan.method when 'pix' then ' no Pix. ' else ' no cartão. ' end$b$,
  $a$v_paid || ' de ' || v_row.deliveries_total || ' peças pagas.')$a$,
  $b$case when v_left = 0 then 'Está tudo pago. '
                         when v_plan.recurring then 'As próximas parcelas são cobradas sozinhas. ' else '' end
                    || 'O que foi pago já pode ser produzido.')$b$);

  perform pg_temp.patch('public.set_collection_plan_state(uuid,text)',
  $a$'/minha-conta/colecoes')$a$, $b$'/minha-conta/colecoes?assinatura=' || v_plan.subscription_id)$b$,
  $a$'/painel/colecoes', 'Abrir no painel'$a$, $b$'/painel/colecoes?assinatura=' || v_plan.subscription_id, 'Abrir no painel'$b$);
  perform pg_temp.patch('public.cancel_collection_plan(uuid,uuid)',
  $a$'/minha-conta/colecoes')$a$, $b$'/minha-conta/colecoes?assinatura=' || v_row.id)$b$,
  $a$'/painel/colecoes', 'Abrir no painel'$a$, $b$'/painel/colecoes?assinatura=' || v_row.id, 'Abrir no painel'$b$);
  perform pg_temp.patch('private_api.register_collection_refund(uuid,text,text,numeric,text)',
  $a$'/minha-conta/colecoes')$a$, $b$'/minha-conta/colecoes?assinatura=' || v_row.id)$b$,
  $a$'/painel/colecoes', 'Abrir no painel'$a$, $b$'/painel/colecoes?assinatura=' || v_row.id, 'Abrir no painel'$b$);
  perform pg_temp.patch('public.admin_start_collection(uuid,jsonb,numeric)',
  $a$'/minha-conta/colecoes')$a$, $b$'/minha-conta/colecoes?assinatura=' || v_id)$b$);
  perform pg_temp.patch('public.admin_set_collection_deliveries(uuid[],text,boolean,text)',
  $a$'/minha-conta/colecoes')$a$, $b$'/minha-conta/colecoes?assinatura=' || v_row.subscription_id)$b$);
  perform pg_temp.patch('private_api.notify_collection_request()',
  $a$'/painel/registros', 'Abrir no painel'$a$, $b$'/painel/registros?pedido=' || new.id, 'Abrir no painel'$b$);
  perform pg_temp.patch('public.settle_online_payment(text,text,bigint,text,boolean)',
  $a$'Pago pelo site: '$a$,
  $b$private_api.customer_name(v_quote.user_id) || ' pagou ' || private_api.money_br(p_amount_cents / 100.0) || ': '$b$,
  $a$private_api.money_br(p_amount_cents / 100.0)
        || case v_payment.method$a$,
  $b$case when v_problem is null then 'O pagamento entrou' else private_api.money_br(p_amount_cents / 100.0) end
        || case v_payment.method$b$);
end;
$do$;

revoke all on function private_api.month_name_br(date), private_api.customer_name(uuid),
  private_api.customer_rows(uuid, text), private_api.quote_email_details(uuid, boolean, uuid),
  private_api.collection_email_details(uuid, boolean, uuid), private_api.request_email_details(uuid),
  private_api.order_email_details(text, text, uuid), public.claim_order_emails(integer)
  from public, anon, authenticated;
grant execute on function public.claim_order_emails(integer) to service_role;

notify pgrst, 'reload schema';
commit;
