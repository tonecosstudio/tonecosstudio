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

## Public site catalog on Supabase (owner decision, 2026-12-13)

Separate from the collector sync above: the owner decided on 2026-12-13
to move the **public site catalog** off Cloudflare (Worker
`tonecos-catalogo-api`, D1 + R2) and onto this same Supabase project.
This supersedes the older note in
`src/config/canonical-catalog-endpoint.ts` ("No catalog rows are copied
to Supabase") for the public catalog only — the rule is recorded as
superseded, not erased.

- Schema: migration
  `supabase/migrations/20261213090000_public_catalog_supabase_cutover.sql`
  creates `public_catalog_categories`, `public_catalog_franchises`,
  `public_catalog_folders`, `public_catalog_models`,
  `public_catalog_images`, the public Storage bucket `catalog-public`
  (display WebP objects under the same `media/...` keys the Worker
  serves from R2) and the `public_catalog_*` RPC functions, which return
  Worker-identical JSON so the frontend decoders do not change.
  The "do not create another bucket" rule above governs the **collector**
  scope; `catalog-public` is the owner-approved public-catalog exception.
- Load: `scripts/catalog/load-public-catalog-to-supabase.mjs` exports the
  live Worker API and upserts rows + objects (resumable, count-verified).
  Display versions are the ones the existing pipeline already generated
  from the masters; masters are never recompressed or modified.
- Cutover: `VITE_CATALOG_SOURCE=supabase` in the Pages environment makes
  the public pages read through the RPCs and the bucket. Rollback is
  flipping the variable back — the Worker stays deployed untouched.
- Still on the Worker after this cut: quotes, admin and the
  `/api/telegram-studios/...` media route. Retiring Worker/D1/R2 is a
  later step, only after the site is proven on Supabase.
- Owner steps to apply: `docs/TONART-PUBLIC-CATALOG-SUPABASE-APLICAR.md`.
