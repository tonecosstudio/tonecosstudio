-- Backfill of the already-applied remote migration 20261204124520.
-- Machine tokens are stored only as SHA-256 hashes. The deployed Edge Function
-- validates the raw token, scope, expiry and revocation before any operation.

CREATE TABLE IF NOT EXISTS public.tonart_collector_machine_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL
    CONSTRAINT tonart_collector_machine_credentials_label_check
    CHECK (length(btrim(label)) >= 1 AND length(btrim(label)) <= 120),
  token_hash character(64) NOT NULL UNIQUE
    CONSTRAINT tonart_collector_machine_credentials_token_hash_check
    CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  scopes text[] NOT NULL DEFAULT ARRAY['sync', 'restore', 'read', 'curate']::text[]
    CONSTRAINT tonart_collector_machine_scopes_allowed
    CHECK (scopes <@ ARRAY['sync', 'restore', 'read', 'curate']::text[]),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_used_at timestamptz NULL,
  revoked_at timestamptz NULL
);

ALTER TABLE public.tonart_collector_machine_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tonart_collector_machine_credentials_service_only
  ON public.tonart_collector_machine_credentials;
CREATE POLICY tonart_collector_machine_credentials_service_only
  ON public.tonart_collector_machine_credentials
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON public.tonart_collector_machine_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.tonart_collector_machine_credentials TO service_role;
