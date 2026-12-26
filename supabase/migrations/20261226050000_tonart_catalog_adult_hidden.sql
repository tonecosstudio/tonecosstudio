-- Peças marcadas como conteúdo adulto saem da vitrine.
--
-- Aplicar depois de 20261226030000. A marca (NSFW) já vinha do acervo e o site
-- não a respeitava. Nada é apagado: a peça vai inteira para "Ocultos" no
-- painel, com o motivo, e a carga do catálogo não a traz de volta.
begin;

alter table public.public_catalog_hidden
  add column reason text check (reason is null or length(reason) <= 60);

create function private_api.public_catalog_is_adult(p_name text, p_variant text)
returns boolean language sql immutable set search_path = ''
as $fn$
  select coalesce(p_name, '') || ' ' || coalesce(p_variant, '') ~* '\mnsfw\M';
$fn$;

-- As contagens das categorias e séries saem sempre das peças publicadas.
create function private_api.public_catalog_recount()
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  update public.public_catalog_categories c
     set model_count = (select count(*) from public.public_catalog_models m
                         where m.category_slug = c.slug and m.telegram_preview is null);
  update public.public_catalog_franchises f set model_count = coalesce(n.total, 0)
    from public.public_catalog_franchises g
    left join (select category_slug, franchise_slug, count(*) as total
                 from public.public_catalog_models where telegram_preview is null group by 1, 2) n
      on n.category_slug = g.category_slug and n.franchise_slug = g.slug
   where g.category_slug = f.category_slug and g.slug = f.slug;
end;
$fn$;

insert into public.public_catalog_hidden (model_id, slug, name, snapshot, images, reason)
select m.id, m.slug, m.name, to_jsonb(m),
       coalesce((select jsonb_agg(to_jsonb(i) order by i.position)
                   from public.public_catalog_images i where i.model_id = m.id), '[]'::jsonb),
       'Conteúdo adulto'
  from public.public_catalog_models m
 where private_api.public_catalog_is_adult(m.name, m.variant_name);
delete from public.public_catalog_models m
 using public.public_catalog_hidden h where h.model_id = m.id;
select private_api.public_catalog_recount();

-- Peça nova com a marca também entra oculta. Só a carga (sem login) cai nesta
-- regra: mostrar pelo painel continua funcionando.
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

revoke all on function private_api.public_catalog_is_adult(text, text), private_api.public_catalog_recount()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
