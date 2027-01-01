-- Cópias do catálogo feitas em 22/12/2026 ficaram abertas: qualquer visitante
-- podia ler, apagar e gravar. Fecha o acesso e mantém os dados.
begin;

do $do$
declare
  v_table regclass;
begin
  for v_table in
    select c.oid::regclass from pg_catalog.pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
       and not c.relrowsecurity and c.relname like '%\_backup\_2026%'
  loop
    execute format('alter table %s enable row level security', v_table);
    execute format('revoke all on table %s from public, anon, authenticated', v_table);
  end loop;
end;
$do$;

commit;
