-- Vitrine: tira do ar as versões sensuais de personagens adolescentes ou
-- crianças e uma peça nua sem marca, escolhe as capas dos universos e mostra no
-- painel o motivo de cada peça oculta. Nada é apagado: tudo fica em "Ocultos".
begin;

create or replace function public.admin_catalog_list(p_kind text, p_query text default null, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare v_query text := public.public_catalog_normalize(coalesce(p_query, ''));
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (
    with rows as (
      select public.public_catalog_model_json(
               jsonb_populate_record(null::public.public_catalog_models, h.snapshot))
               || jsonb_build_object('hidden_reason', h.reason) as item,
             h.name, h.hidden_at as at
        from public.public_catalog_hidden h where p_kind = 'hidden'
      union all
      select public.public_catalog_model_json(m), m.name, null
        from public.public_catalog_models m
       where p_kind = 'no_cover' and m.cover_storage_key is null and m.telegram_preview is null
      union all
      select public.public_catalog_model_json(m), m.name, o.updated_at
        from public.public_catalog_overrides o
        join public.public_catalog_models m on m.id = o.model_id where p_kind = 'renamed'
    ), found as (
      select * from rows
       where v_query = '' or position(v_query in public.public_catalog_normalize(name)) > 0
    )
    select jsonb_build_object('total', (select count(*) from found), 'items',
      coalesce((select jsonb_agg(p.item order by p.at desc nulls last, p.name)
                  from (select * from found order by at desc nulls last, name
                         limit 48 offset greatest(0, coalesce(p_offset, 0))) p), '[]'::jsonb)));
end;
$fn$;

insert into public.public_catalog_hidden (model_id, slug, name, snapshot, images, reason)
select m.id, m.slug, m.name, to_jsonb(m),
       coalesce((select jsonb_agg(to_jsonb(i) order by i.position)
                   from public.public_catalog_images i where i.model_id = m.id), '[]'::jsonb),
       case when m.id = 'org-12722' then 'Conteúdo adulto'
            else 'Personagem menor de idade em versão sensual' end
  from public.public_catalog_models m
 where m.id in (
    'org-12722',
    'org-12700', 'org-16347', 'org-18630', 'org-20942', 'org-19854', 'org-5413',
    'org-19270', 'org-9764', 'org-9765', 'org-19193', 'org-9790', 'org-9816',
    'org-8175', 'org-15603', 'org-4155', 'org-5454', 'org-7960', 'org-8153',
    'org-8154', 'org-7923', 'org-8134', 'org-8156', 'org-110', 'org-11763',
    'org-12162', 'org-18099', 'org-20804', 'org-21329', 'org-7189', 'org-9737',
    'org-19518', 'org-11295', 'org-17373', 'org-21739', 'org-11577', 'org-13298',
    'org-5382', 'org-5392', 'org-8035', 'org-19220', 'org-17441', 'org-11619',
    'org-19430', 'org-11576', 'org-17762', 'org-19269', 'org-5402', 'org-7388',
    'org-16761', 'org-16765', 'org-7930', 'org-10936', 'org-19248'
  );
delete from public.public_catalog_models m
 using public.public_catalog_hidden h where h.model_id = m.id;

update public.public_catalog_categories c set cover_storage_key = m.cover_storage_key
  from (values ('animes-desenhos', 'org-1075'), ('games', 'org-13645'), ('marvel-dc', 'org-10772'),
               ('filmes-series', 'org-12288'), ('originais-do-studio', 'org-5220')) v (slug, model_id)
  join public.public_catalog_models m on m.id = v.model_id and m.cover_storage_key is not null
 where c.slug = v.slug;
select public.public_catalog_rebuild();

commit;
