-- O índice de busca acumula nomes antigos: tira "kid buu" da peça do Eustass Kid.
begin;

update public.public_catalog_models
   set search_normalized = replace(search_normalized, 'kid buu ', '')
 where id = 'org-1085' and search_normalized like '%kid buu %';

commit;
