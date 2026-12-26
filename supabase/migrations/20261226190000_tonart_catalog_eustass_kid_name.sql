-- A peça do Eustass Kid estava com o nome de outro personagem (Kid Buu).
begin;

update public.public_catalog_models
   set name = 'Eustass Kid', variant_name = 'Eustass Kid'
 where id = 'org-1085' and name = 'Kid Buu';

commit;
