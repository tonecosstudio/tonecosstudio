-- "Chegaram ao catálogo": mesma resposta de 20261222210000, sem ler a tabela
-- inteira de modelos. O OR entre destaque e recente impedia o uso do índice
-- parcial de recent_rank; aqui cada lado busca só as linhas que precisa.
begin;

create or replace function public.public_catalog_recent(p_limit integer default 12)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  items jsonb := '[]'::jsonb;
  rec public.public_catalog_models%rowtype;
  v_limit integer := least(greatest(coalesce(p_limit, 12), 1), 24);
begin
  for rec in
    with picked as (
      select f.model_id as id, f.position as place, null::integer as recent_rank
        from public.public_catalog_featured f
      union all
      (select r.id, null, r.recent_rank
         from public.public_catalog_models r
        where r.recent_rank is not null
          and r.telegram_preview is null
          and not exists (
            select 1 from public.public_catalog_featured f where f.model_id = r.id
          )
        order by r.recent_rank
        limit v_limit)
    )
    select m.*
      from picked p
      join public.public_catalog_models m on m.id = p.id
     where m.telegram_preview is null
     order by p.place nulls last, p.recent_rank
     limit v_limit
  loop
    items := items || jsonb_build_array(public.public_catalog_model_json(rec));
  end loop;
  return jsonb_build_object('items', items);
end;
$fn$;

commit;
