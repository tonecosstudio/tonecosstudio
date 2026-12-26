-- Nova versão dos termos de uso: entra a regra da entrada e da desistência.
--
-- O cadastro grava a versão aceita, e o banco recusa versão desconhecida. As
-- anteriores ficam aceitas porque o site antigo, no ar com o mesmo banco,
-- ainda envia a primeira. A política de privacidade não mudou.
-- Aplicar ANTES de publicar o site que envia a versão nova.
begin;

alter table private_api.tonart_legal_acceptances
  drop constraint tonart_legal_acceptances_terms_version_check,
  add constraint tonart_legal_acceptances_terms_version_check
    check (terms_version in ('2026-11-29', '2026-12-25', '2026-12-26'));

create or replace function private_api.capture_tonart_legal_acceptance()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_terms_version text := new.raw_user_meta_data ->> 'tonart_terms_version';
  v_privacy_version text := new.raw_user_meta_data ->> 'tonart_privacy_version';
begin
  if new.raw_user_meta_data ->> 'tonart_terms_accepted' is distinct from 'true'
     or new.raw_user_meta_data ->> 'tonart_privacy_accepted' is distinct from 'true'
     or coalesce(v_terms_version, '') not in ('2026-11-29', '2026-12-25', '2026-12-26')
     or v_privacy_version is distinct from '2026-11-29' then
    raise exception 'TONART legal acceptance is required before account creation'
      using errcode = '23514';
  end if;
  insert into private_api.tonart_legal_acceptances (
    user_id, terms_version, privacy_version, terms_accepted_at, privacy_accepted_at)
  values (new.id, v_terms_version, v_privacy_version, now(), now())
  on conflict (user_id) do nothing;
  return new;
end;
$function$;

commit;
