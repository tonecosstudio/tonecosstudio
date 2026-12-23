-- Colecionador: peças recebidas, registro de compras anteriores ao site e
-- pedidos de coleção (mensal ou de uma vez). Decisão do dono, 22/12/2026.
--
-- PREPARADA, NÃO APLICADA. Só cria objetos novos e amplia a lista de
-- settings legíveis pelo site; não altera nem apaga dado existente.
--
-- Autoridade: o cliente envia registros e pedidos; só o admin transforma um
-- registro em peça. O contato informado é uma pista para o admin conferir,
-- nunca prova de posse, por isso nada é vinculado automaticamente por ele.
-- Nenhuma imagem é guardada aqui (divisão de 13/12).
begin;

create table public.piece_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  contact_channel text not null
    check (contact_channel in ('whatsapp', 'instagram', 'email', 'other')),
  contact_value text not null check (length(contact_value) between 3 and 160),
  note text check (note is null or length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'answered')),
  reply text check (reply is null or length(reply) <= 500),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index piece_claims_user_idx on public.piece_claims (user_id, created_at desc);
create index piece_claims_pending_idx on public.piece_claims (created_at) where status = 'pending';
create index piece_claims_reviewed_by_idx on public.piece_claims (reviewed_by);

create table public.piece_claim_items (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.piece_claims(id) on delete cascade,
  position smallint not null,
  title text not null check (length(title) between 1 and 160),
  catalog_model_slug text
    check (catalog_model_slug is null or catalog_model_slug ~ '^[a-z0-9][a-z0-9-]{0,239}$'),
  approx_year smallint check (approx_year is null or approx_year between 2017 and 2100),
  decision text not null default 'pending'
    check (decision in ('pending', 'confirmed', 'rejected'))
);
create index piece_claim_items_claim_idx on public.piece_claim_items (claim_id, position);

create table public.collector_pieces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  claim_item_id uuid unique references public.piece_claim_items(id) on delete set null,
  title text not null check (length(title) between 1 and 160),
  catalog_model_slug text
    check (catalog_model_slug is null or catalog_model_slug ~ '^[a-z0-9][a-z0-9-]{0,239}$'),
  price_brl numeric(10,2) check (price_brl is null or price_brl > 0),
  received_on date,
  origin text not null check (origin in ('before_site', 'order', 'collection')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index collector_pieces_user_idx on public.collector_pieces (user_id, received_on);
create index collector_pieces_created_by_idx on public.collector_pieces (created_by);
comment on column public.collector_pieces.price_brl is
  'Valor usado nos pontos de rank. Nulo = desconhecido. Peça de coleção entra pelo preço avulso.';

create table public.collection_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  collection_name text not null check (length(collection_name) between 1 and 120),
  pieces smallint not null check (pieces in (3, 6, 12)),
  payment_mode text not null check (payment_mode in ('monthly', 'full')),
  shown_total numeric(10,2) not null check (shown_total > 0),
  status text not null default 'new' check (status in ('new', 'answered')),
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index collection_requests_open_unique
  on public.collection_requests (user_id, collection_name) where status = 'new';
create index collection_requests_user_idx on public.collection_requests (user_id, created_at desc);
comment on column public.collection_requests.shown_total is
  'Total que a tela mostrou ao cliente. Informativo: o preço cobrado é confirmado pelo admin.';

-- Fechadas para a Data API: tudo passa pelas RPCs abaixo.
alter table public.piece_claims enable row level security;
alter table public.piece_claim_items enable row level security;
alter table public.collector_pieces enable row level security;
alter table public.collection_requests enable row level security;
revoke all on public.piece_claims, public.piece_claim_items,
  public.collector_pieces, public.collection_requests from public, anon, authenticated;
grant all on public.piece_claims, public.piece_claim_items,
  public.collector_pieces, public.collection_requests to service_role;

create function private_api.piece_claim_json(p_claim public.piece_claims)
returns jsonb language sql stable set search_path = ''
as $fn$
  select jsonb_build_object(
    'id', p_claim.id, 'status', p_claim.status, 'createdAt', p_claim.created_at,
    'contactChannel', p_claim.contact_channel, 'contactValue', p_claim.contact_value,
    'note', p_claim.note, 'reply', p_claim.reply,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'title', i.title, 'modelSlug', i.catalog_model_slug,
        'approxYear', i.approx_year, 'decision', i.decision) order by i.position)
      from public.piece_claim_items i where i.claim_id = p_claim.id), '[]'::jsonb));
$fn$;

create function private_api.collection_request_json(p_request public.collection_requests)
returns jsonb language sql immutable set search_path = ''
as $fn$
  select jsonb_build_object(
    'id', p_request.id, 'collectionName', p_request.collection_name,
    'pieces', p_request.pieces, 'paymentMode', p_request.payment_mode,
    'shownTotal', p_request.shown_total, 'status', p_request.status,
    'createdAt', p_request.created_at);
$fn$;

create function public.get_my_collector_card()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'tonecos_login_required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'pieces', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'title', p.title, 'modelSlug', p.catalog_model_slug,
        'priceBrl', p.price_brl, 'receivedOn', p.received_on, 'origin', p.origin)
        order by p.received_on nulls last, p.created_at)
      from public.collector_pieces p where p.user_id = v_user), '[]'::jsonb),
    'claims', coalesce((
      select jsonb_agg(private_api.piece_claim_json(c) order by c.created_at desc)
      from public.piece_claims c where c.user_id = v_user), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(private_api.collection_request_json(r) order by r.created_at desc)
      from public.collection_requests r where r.user_id = v_user), '[]'::jsonb));
end;
$fn$;

create function public.submit_piece_claim(
  p_contact_channel text, p_contact_value text, p_note text, p_items jsonb
) returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  v_user uuid := (select auth.uid());
  v_claim uuid;
begin
  if v_user is null then
    raise exception 'tonecos_login_required' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 60 then
    raise exception 'PIECE_CLAIM_ITEMS_INVALID' using errcode = '22023';
  end if;
  -- Serializa envios do mesmo cliente para o limite valer sob concorrência.
  perform 1 from public.profiles where id = v_user for update;
  if (select count(*) from public.piece_claims
       where user_id = v_user and status = 'pending') >= 3 then
    raise exception 'PIECE_CLAIM_LIMIT' using errcode = '22023';
  end if;
  insert into public.piece_claims (user_id, contact_channel, contact_value, note)
  values (v_user, p_contact_channel, btrim(p_contact_value), nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_claim;
  insert into public.piece_claim_items (claim_id, position, title, catalog_model_slug, approx_year)
  select v_claim, e.n, btrim(e.item->>'title'), nullif(e.item->>'modelSlug', ''),
         nullif(e.item->>'approxYear', '')::smallint
    from jsonb_array_elements(p_items) with ordinality as e(item, n);
  return v_claim;
end;
$fn$;

create function public.submit_collection_request(
  p_collection_name text, p_pieces integer, p_payment_mode text, p_shown_total numeric
) returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null then
    raise exception 'tonecos_login_required' using errcode = '42501';
  end if;
  insert into public.collection_requests (user_id, collection_name, pieces, payment_mode, shown_total)
  values (v_user, btrim(p_collection_name), p_pieces, p_payment_mode, p_shown_total)
  on conflict (user_id, collection_name) where status = 'new' do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'COLLECTION_REQUEST_EXISTS' using errcode = '23505';
  end if;
  return v_id;
end;
$fn$;

create function public.admin_collector_inbox()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'claims', coalesce((
      select jsonb_agg(private_api.piece_claim_json(c)
        || jsonb_build_object('customerName', p.full_name, 'customerEmail', p.email)
        order by (c.status = 'pending') desc, c.created_at desc)
      from (select * from public.piece_claims
             order by (status = 'pending') desc, created_at desc limit 200) c
      join public.profiles p on p.id = c.user_id), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(private_api.collection_request_json(r)
        || jsonb_build_object('customerName', p.full_name, 'customerEmail', p.email)
        order by (r.status = 'new') desc, r.created_at desc)
      from (select * from public.collection_requests
             order by (status = 'new') desc, created_at desc limit 200) r
      join public.profiles p on p.id = r.user_id), '[]'::jsonb));
end;
$fn$;

-- Uma resposta por registro, com decisão para todos os itens de uma vez.
create function public.admin_review_piece_claim(
  p_claim_id uuid, p_reply text, p_decisions jsonb
) returns integer language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
  v_claim public.piece_claims%rowtype;
  v_total integer;
  v_matched integer;
  v_confirmed integer;
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_decisions is null or jsonb_typeof(p_decisions) <> 'array' then
    raise exception 'PIECE_CLAIM_DECISIONS_INVALID' using errcode = '22023';
  end if;
  select * into v_claim from public.piece_claims where id = p_claim_id for update;
  if not found then
    raise exception 'PIECE_CLAIM_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_claim.status <> 'pending' then
    raise exception 'PIECE_CLAIM_ALREADY_ANSWERED' using errcode = '22023';
  end if;
  update public.piece_claim_items i set decision = d."decision"
    from jsonb_to_recordset(p_decisions) as d("itemId" uuid, "decision" text)
   where i.id = d."itemId" and i.claim_id = p_claim_id
     and d."decision" in ('confirmed', 'rejected');
  get diagnostics v_matched = row_count;
  select count(*) into v_total from public.piece_claim_items where claim_id = p_claim_id;
  if v_matched <> v_total or jsonb_array_length(p_decisions) <> v_total then
    raise exception 'PIECE_CLAIM_DECISIONS_INCOMPLETE' using errcode = '22023';
  end if;
  insert into public.collector_pieces
    (user_id, claim_item_id, title, catalog_model_slug, price_brl, received_on, origin, created_by)
  select v_claim.user_id, i.id, i.title, i.catalog_model_slug, d."priceBrl", d."receivedOn",
         'before_site', v_admin
    from public.piece_claim_items i
    join jsonb_to_recordset(p_decisions) as d("itemId" uuid, "priceBrl" numeric, "receivedOn" date)
      on d."itemId" = i.id
   where i.claim_id = p_claim_id and i.decision = 'confirmed';
  get diagnostics v_confirmed = row_count;
  update public.piece_claims
     set status = 'answered', reply = nullif(btrim(coalesce(p_reply, '')), ''),
         reviewed_at = now(), reviewed_by = v_admin
   where id = p_claim_id;
  insert into public.user_notifications (user_id, type, title, message, action_url)
  values (v_claim.user_id, 'collector_pieces', 'Seu registro de peças foi respondido',
    case when v_confirmed = 0 then 'Não conseguimos confirmar as peças. Veja a resposta na sua conta.'
         when v_confirmed = 1 then '1 peça entrou no seu card.'
         else v_confirmed || ' peças entraram no seu card.' end,
    '/home-rank/conta');
  return v_confirmed;
end;
$fn$;

create function public.admin_answer_collection_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  update public.collection_requests set status = 'answered', answered_at = now()
   where id = p_request_id and status = 'new';
  if not found then
    raise exception 'COLLECTION_REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$fn$;

revoke all on function private_api.piece_claim_json(public.piece_claims),
  private_api.collection_request_json(public.collection_requests) from public, anon, authenticated;
revoke all on function public.get_my_collector_card(),
  public.submit_piece_claim(text, text, text, jsonb),
  public.submit_collection_request(text, integer, text, numeric),
  public.admin_collector_inbox(),
  public.admin_review_piece_claim(uuid, text, jsonb),
  public.admin_answer_collection_request(uuid) from public, anon;
grant execute on function public.get_my_collector_card(),
  public.submit_piece_claim(text, text, text, jsonb),
  public.submit_collection_request(text, integer, text, numeric),
  public.admin_collector_inbox(),
  public.admin_review_piece_claim(uuid, text, jsonb),
  public.admin_answer_collection_request(uuid) to authenticated, service_role;

insert into public.system_settings (key, value) values
  ('rank_points_per_piece', '100'),
  ('rank_points_per_real', '1'),
  ('rank_unknown_piece_value', '300'),
  ('rank_min_points_d', '1200'),
  ('rank_min_points_c', '2400'),
  ('rank_min_points_b', '4800'),
  ('rank_min_points_a', '9600'),
  ('rank_min_points_s', '14400'),
  ('collection_payment_monthly_enabled', 'true'),
  ('collection_payment_full_enabled', 'true'),
  ('collection_full_discount_percent', '0')
on conflict (key) do nothing;

-- As chaves `coins_*` e `deposit_tier_*` não estavam na lista: mesmo gravadas
-- no banco, o site público não conseguia lê-las e seguia no valor local.
alter policy tonart_system_settings_public_allowlist on public.system_settings
  using (key = any (array[
    'company_name', 'company_address', 'company_logo_url', 'cnpj', 'legal_name',
    'contact_email', 'support_email', 'privacy_email', 'dpo_email', 'phone_primary',
    'phone_whatsapp', 'business_hours', 'website_url', 'facebook_url', 'instagram_url',
    'twitter_url', 'youtube_url', 'default_price_full', 'default_price_pix',
    'default_deposit_amount', 'pix_discount_percentage', 'max_installments_no_interest',
    'max_installments_with_interest', 'production_days_min', 'production_days_max',
    'shipping_business_days', 'sales_duration_days', 'delivery_interval_days',
    'character_choice_days', 'balance_payment_days', 'exchange_deadline_days',
    'days_to_next_delivery', 'user_online_threshold_minutes',
    'notification_polling_interval_ms', 'toast_duration_ms', 'default_page_size',
    'search_debounce_ms', 'input_debounce_ms', 'image_compression_quality',
    'max_image_size_mb', 'hero_image_url',
    'deposit_tier_1_max_price', 'deposit_tier_1_amount', 'deposit_tier_2_max_price',
    'deposit_tier_2_amount', 'deposit_tier_3_amount',
    'coins_cashback_base_percent', 'coins_cashback_collector_percent',
    'coins_cashback_legend_percent', 'coins_usage_cap_percent', 'coins_plan_bonus_per_piece',
    'rank_points_per_piece', 'rank_points_per_real', 'rank_unknown_piece_value',
    'rank_min_points_d', 'rank_min_points_c', 'rank_min_points_b', 'rank_min_points_a',
    'rank_min_points_s', 'collection_payment_monthly_enabled',
    'collection_payment_full_enabled', 'collection_full_discount_percent'
  ]::text[]));

notify pgrst, 'reload schema';
commit;
