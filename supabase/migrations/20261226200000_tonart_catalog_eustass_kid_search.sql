-- A busca ainda guardava o nome errado (Kid Buu) na peça do Eustass Kid.
begin;

update public.public_catalog_models
   set search_text = replace(search_text, 'Kid Buu ', 'Eustass Kid ')
 where id = 'org-1085' and search_text like 'Kid Buu %';

commit;
