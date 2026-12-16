// Deprecated public quote ingestion: one canonical authenticated quotes RPC replaces it.
// Intentionally no Supabase imports, secrets, storage writes, or external requests.
Deno.serve((_request: Request) => new Response(null, {
  status: 410,
  headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
}));