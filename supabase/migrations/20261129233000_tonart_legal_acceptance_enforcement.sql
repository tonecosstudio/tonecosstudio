BEGIN;

CREATE OR REPLACE FUNCTION private_api.capture_tonart_legal_acceptance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_terms_version text := NEW.raw_user_meta_data ->> 'tonart_terms_version';
  v_privacy_version text := NEW.raw_user_meta_data ->> 'tonart_privacy_version';
  v_terms_accepted text := NEW.raw_user_meta_data ->> 'tonart_terms_accepted';
  v_privacy_accepted text := NEW.raw_user_meta_data ->> 'tonart_privacy_accepted';
BEGIN
  IF v_terms_accepted IS DISTINCT FROM 'true'
     OR v_privacy_accepted IS DISTINCT FROM 'true'
     OR v_terms_version IS DISTINCT FROM '2026-11-29'
     OR v_privacy_version IS DISTINCT FROM '2026-11-29' THEN
    RAISE EXCEPTION 'TONART legal acceptance is required before account creation'
      USING ERRCODE = '23514';
  END IF;

  INSERT INTO private_api.tonart_legal_acceptances (
    user_id, terms_version, privacy_version,
    terms_accepted_at, privacy_accepted_at
  )
  VALUES (
    NEW.id, v_terms_version, v_privacy_version, now(), now()
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

COMMIT;