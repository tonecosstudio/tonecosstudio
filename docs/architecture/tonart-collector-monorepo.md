# TONART Studio — Collector monorepo integration

The Telegram collector is a first-party TONART Studio capability. Its source, tests,
developer commands, authenticated admin entry point, canonical Edge Function, and
Supabase migrations are maintained in the tonecosstudio repository.

## Boundaries

- apps/telegram-image-collector: local Telegram agent, local UI, queue, media handling,
  and tests.
- src/pages/admin/collector: authenticated admin entry point to the local gallery.
- supabase/functions/tonart-collector-agent: one canonical machine-agent Edge Function.
- supabase/migrations: one canonical migration history and taxonomy RPC.

The local agent is intentionally not deployed as a public Vercel service. Telegram
session state and local media remain on the authorized desktop. The hosted admin route
provides an entry point and launches the local gallery only when the local agent is
running.

## Commands

Run from the monorepo root:

- npm run collector:install
- npm run collector:start
- npm run collector:test
- npm run collector:check

After this integration is merged, do not maintain or push a separate collector repository.
