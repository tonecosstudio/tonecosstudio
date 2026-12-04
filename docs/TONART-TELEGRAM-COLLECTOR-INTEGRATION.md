# TONART Telegram Collector — integração canônica

## Owners e fonte de verdade

- `tonecosstudio/tonecosstudio` owns the TONART Supabase project source: migrations and the `tonart-collector-agent` Edge Function.
- `tonecosstudio/tonart-telegram-image-collector` owns the local Telegram host, SQLite queue, WebP conversion, download/restore orchestration and its machine-agent client.
- Supabase project: `icmtmaakjucmuzxnofkd`.
- Private Storage bucket: `tonart-collector-assets`. Canonical media is WebP; object identity is SHA-256 and paths are deterministic.
- The database ledger owns source/post/asset/occurrence identity and provenance. Local SQLite remains the working queue and retry/checkpoint store; it is not a second cloud catalog.

## Machine authentication

`tonart-collector-agent` is the existing machine API. It validates the `x-tonart-collector-token` header against a SHA-256 hash in `public.tonart_collector_machine_credentials`, then checks expiry, revocation and per-token scopes. The raw token must never be committed or stored in SQL.

The function uses the server-side Supabase service credential from Edge Function secrets. The local collector uses only the publishable key plus the machine token; it must not receive `service_role` or a secret key.

Supported actions are `dashboard`, `prepare`, `complete`, `gallery`, `restore-page` and `curate`. Sync uses a prepare/upload/complete flow: the function issues a short-lived signed upload token, the host uploads the WebP through Storage's signed-upload endpoint with a single PUT, and `complete` verifies the WebP object, size and SHA-256 before committing the occurrence and audit event. The signed TUS endpoint is not used because it does not accept this upload token as the object-write authorization.

The function has `verify_jwt = false` in local Supabase config because it authenticates this machine API with its own token header. This is not anonymous access: every action must pass machine identity and scope validation.

## GPT and MCP operations

GPT/MCP can work directly against this project through the connected Supabase MCP account. Use the project ID above and the existing tables/functions/Storage bucket. Do not ask the owner to paste a Supabase password, access token or service key into chat. Do not create another database, bucket, sync worker or queue.

For local host automation, use a DPAPI-protected machine token with the narrow scopes required by the task. Revoke or rotate the token through the existing machine-credential owner workflow; never log the token. Machine token provisioning is a security-sensitive operation and must preserve owner approval and audit.

## Migration provenance

The collector library migrations were copied byte-for-byte from the collector repository into this TONART repository. The machine identity migration source was backfilled from the already-applied remote migration ledger and verified against the live table constraints, nullability, defaults and service-role-only RLS policy. The Edge Function source was retrieved from the active deployed version and checked into this repository; this source synchronization does not deploy a new function version.

Do not reapply the already-applied remote migrations to production. Future schema/function changes must be authored here, tested, reviewed and deployed through the existing Supabase owner gates.
