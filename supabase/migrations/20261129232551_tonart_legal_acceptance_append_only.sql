BEGIN;
REVOKE ALL ON TABLE private_api.tonart_legal_acceptances FROM service_role;
GRANT SELECT ON TABLE private_api.tonart_legal_acceptances TO service_role;
COMMIT;