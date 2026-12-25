-- Painel: clientes com saldo, peças e última visita em uma leitura só,
-- extrato completo de Coins e anotação interna por cliente.
--
-- Aplicar depois de 20261223120000. Só cria objetos novos; não altera nem
-- apaga dado existente. Sem ela o painel segue funcionando, com o saldo na
-- ficha de cada cliente e os 25 lançamentos mais novos.
begin;

-- Anotação da equipe. O cliente nunca lê: não há permissão nem política.
create table public.customer_notes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  note text not null check (length(note) between 1 and 2000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
create index customer_notes_updated_by_idx on public.customer_notes (updated_by);
alter table public.customer_notes enable row level security;
revoke all on public.customer_notes from public, anon, authenticated;
grant all on public.customer_notes to service_role;

create function public.admin_customers()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'email', p.email, 'name', p.full_name,
        -- Mesma regra do diretório: contato só de quem já pediu orçamento.
        'phone', case when p.asked then coalesce(p.whatsapp, p.phone) end,
        'city', case when p.asked then p.delivery_address->>'city' end,
        'state', case when p.asked then p.delivery_address->>'state' end,
        'createdAt', p.created_at,
        'lastSeenAt', u.last_sign_in_at,
        'isAdmin', exists (select 1 from private_api.admin_users a where a.user_id = p.id),
        'note', n.note,
        'piecePrices', coalesce((
          select jsonb_agg(c.price_brl) from public.collector_pieces c where c.user_id = p.id), '[]'::jsonb),
        'coins', (
          select jsonb_build_object(
            'balance', coalesce(sum(l.remaining) filter (where l.expires_at is null or l.expires_at > now()), 0),
            'expiring', coalesce(sum(l.remaining) filter (
              where l.expires_at > now() and l.expires_at <= now() + interval '30 days'), 0),
            'nextExpiryAt', min(l.expires_at) filter (where l.expires_at > now()),
            'earned', (select coalesce(sum(e.delta), 0) from public.tonecos_coin_entries e
                        where e.user_id = p.id and e.delta > 0),
            'spent', (select coalesce(-sum(e.delta), 0) from public.tonecos_coin_entries e
                       where e.user_id = p.id and e.delta < 0))
          from private_api.tonecos_coin_lot_balances(p.id, now()) l)
      ) order by p.created_at desc, p.id desc), '[]'::jsonb)
    from (
      select x.*, exists (select 1 from public.quotes q where q.user_id = x.id) as asked
        from public.profiles x order by x.created_at desc, x.id desc limit 5000) p
    left join auth.users u on u.id = p.id
    left join public.customer_notes n on n.user_id = p.id);
end;
$fn$;

create function public.admin_coin_ledger(
  p_user_id uuid default null, p_limit integer default 50, p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_limit is null or p_limit not between 1 and 100 or p_offset is null or p_offset not between 0 and 100000 then
    raise exception 'COIN_LEDGER_QUERY_INVALID' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'total', (select count(*) from public.tonecos_coin_entries e
               where p_user_id is null or e.user_id = p_user_id),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', e.id, 'userId', e.user_id, 'userEmail', p.email, 'type', e.entry_type,
          'delta', e.delta, 'reason', e.reason, 'createdAt', e.created_at,
          'expiresAt', e.expires_at, 'reversesEntryId', e.reverses_entry_id,
          'reversed', exists (select 1 from public.tonecos_coin_entries r where r.reverses_entry_id = e.id))
        order by e.created_at desc, e.id desc)
      from (select * from public.tonecos_coin_entries x
             where p_user_id is null or x.user_id = p_user_id
             order by x.created_at desc, x.id desc limit p_limit offset p_offset) e
      left join public.profiles p on p.id = e.user_id), '[]'::jsonb));
end;
$fn$;

-- Texto vazio apaga a anotação.
create function public.admin_set_customer_note(p_user_id uuid, p_note text)
returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'CUSTOMER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if length(v_note) > 2000 then
    raise exception 'CUSTOMER_NOTE_TOO_LONG' using errcode = '22023';
  end if;
  if v_note = '' then
    delete from public.customer_notes where user_id = p_user_id;
  else
    insert into public.customer_notes (user_id, note, updated_by) values (p_user_id, v_note, v_admin)
    on conflict (user_id) do update
      set note = excluded.note, updated_at = now(), updated_by = excluded.updated_by;
  end if;
end;
$fn$;

revoke all on function public.admin_customers(), public.admin_coin_ledger(uuid, integer, integer),
  public.admin_set_customer_note(uuid, text) from public, anon;
grant execute on function public.admin_customers(), public.admin_coin_ledger(uuid, integer, integer),
  public.admin_set_customer_note(uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
