-- A vitrine lê tudo por `public_catalog_browse` (20261226060000). Aplicar só
-- depois que o site novo estiver no ar: a versão anterior ainda usa estas.
begin;

drop function if exists public.public_catalog_grouped_page(text, text, text, text, text, text, boolean, integer, text);
drop function if exists public.public_catalog_encode_group_cursor(text, text);
drop function if exists public.public_catalog_decode_group_cursor(text);
drop index if exists public.public_catalog_models_group_idx;

notify pgrst, 'reload schema';
commit;
