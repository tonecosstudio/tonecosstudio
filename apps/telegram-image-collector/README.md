# TONART Studio — Telegram Image Collector

This package is a first-party TONART Studio capability in the tonecosstudio monorepo.
It is the local ingestion and curation agent, not a separate product or repository.

## Local development

From the monorepo root, run:

    npm run collector:install
    npm run collector:start
    npm run collector:test
    npm run collector:check

The local service listens on http://127.0.0.1:17640. It must run on the authorized
computer that owns the Telegram session and local media ledger.

## Single source of truth

The app source and tests live here. The canonical Supabase Edge Function and migrations
live in the monorepo root:

- supabase/functions/tonart-collector-agent
- supabase/migrations

Do not copy or maintain a second function/migration tree inside this package.

## Local data and secrets

Never commit Telegram sessions, environment files, SQLite databases, media downloads,
logs, or local queue data. They remain on the authorized computer and are excluded
by ignore rules.
