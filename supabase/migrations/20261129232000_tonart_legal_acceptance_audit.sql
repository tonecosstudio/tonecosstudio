BEGIN;

CREATE TABLE private_api.tonart_legal_acceptances (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  terms_version text NOT NULL CHECK (terms_version = '2026-11-29'),
  privacy_version text NOT NULL CHECK (privacy_version = '2026-11-29'),
  terms_accepted_at timestamptz NOT NULL DEFAULT now(),
  privacy_accepted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private_api.tonart_legal_acceptances ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private_api.tonart_legal_acceptances
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE private_api.tonart_legal_acceptances TO service_role;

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
  IF v_terms_accepted = 'true'
     AND v_privacy_accepted = 'true'
     AND v_terms_version = '2026-11-29'
     AND v_privacy_version = '2026-11-29' THEN
    INSERT INTO private_api.tonart_legal_acceptances (
      user_id, terms_version, privacy_version,
      terms_accepted_at, privacy_accepted_at
    )
    VALUES (
      NEW.id, v_terms_version, v_privacy_version, now(), now()
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private_api.capture_tonart_legal_acceptance()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS tonecos_capture_legal_acceptance ON auth.users;
CREATE TRIGGER tonecos_capture_legal_acceptance
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private_api.capture_tonart_legal_acceptance();

COMMENT ON TABLE private_api.tonart_legal_acceptances IS
  'Append-only record of the exact TONART legal document versions accepted during account creation.';

COMMIT;