-- Uma grafia só nos nomes que vieram das legendas.
begin;

alter function private_api.public_catalog_organize(public.public_catalog_models)
  rename to public_catalog_organize_base;

create function private_api.public_catalog_organize(m public.public_catalog_models)
returns public.public_catalog_models language plpgsql stable set search_path = ''
as $fn$
declare v_name text;
begin
  m := private_api.public_catalog_organize_base(m);
  v_name := regexp_replace(
    regexp_replace(
      regexp_replace(m.name, '\msuper saiyan\M', 'Super Saiyajin', 'gi'),
      '\mozaru\M', 'Oozaru', 'gi'),
    '\s*\(crian[çc]a\)', ' criança', 'gi');
  if v_name <> m.name then
    if m.character_name = m.name then m.character_name := v_name; end if;
    m.name := v_name;
    m.character_key := public.public_catalog_normalize(m.character_name);
    if position(public.public_catalog_normalize(v_name) in m.search_normalized) = 0 then
      m.search_normalized := public.public_catalog_normalize(v_name) || ' ' || m.search_normalized;
    end if;
  end if;
  return m;
end;
$fn$;

revoke all on function private_api.public_catalog_organize(public.public_catalog_models),
  private_api.public_catalog_organize_base(public.public_catalog_models) from public, anon, authenticated;

update public.public_catalog_models set name = name
 where name ~* '(\msuper saiyan\M|\mozaru\M|\(crian[çc]a\))';
select public.public_catalog_rebuild();

commit;
