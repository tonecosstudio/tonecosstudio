# Catálogo público no Supabase — passo a passo para aplicar

Decisão do dono em 13/12/2026: migrar o catálogo público do site do
Cloudflare (Worker `tonecos-catalogo-api` + D1 + R2) para o Supabase
(projeto `icmtmaakjucmuzxnofkd`). O Worker **continua no ar** como caminho
de volta — nada é apagado nesta etapa.

São 3 passos, todos seus (o agente não tem a chave de serviço nem acesso
ao painel):

## Passo 1 — Criar o schema no Supabase (SQL Editor)

1. Abra o Supabase do projeto TONART → **SQL Editor**.
2. Cole TODO o conteúdo do arquivo
   `supabase/migrations/20261213090000_public_catalog_supabase_cutover.sql`
   do repositório `tonecosstudio` e clique em **Run**.
3. Ele cria as tabelas `public_catalog_*`, o bucket público
   `catalog-public` e as funções `public_catalog_*` que o site chama.
   Pode rodar de novo sem estragar nada (é idempotente).

## Passo 2 — Carregar os dados e as imagens (terminal, no PC)

No PowerShell, dentro da pasta do repositório `tonecosstudio`:

```powershell
npm ci   # só na primeira vez, se as dependências ainda não estiverem instaladas
$env:SUPABASE_SERVICE_ROLE_KEY = "<cole aqui a service_role key do projeto>"
node scripts/catalog/load-public-catalog-to-supabase.mjs --load
Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY
```

- A `service_role` key fica em Supabase → **Project Settings → API**.
  Cole só no terminal, **nunca** em arquivo, chat ou commit.
- O script exporta o catálogo ao vivo do Worker (2.575 modelos
  publicados), sobe as linhas e copia os objetos de exibição WebP para o
  bucket `catalog-public` com as mesmas chaves `media/...`.
- Ele é retomável: se cair no meio, rode o mesmo comando de novo — ele
  continua de onde parou (checkpoints em `tmp/public-catalog-export/`).
- No fim ele verifica sozinho: contagens do Supabase × contagens da
  exportação e um teste das funções com a chave pública.

## Passo 3 — Virar a chave no site (Cloudflare Pages)

1. Cloudflare Pages → projeto do site → **Settings → Environment
   variables** (Production).
2. Adicione: `VITE_CATALOG_SOURCE` = `supabase`.
3. Faça um novo deploy (Deployments → Retry/redeploy, ou um push qualquer
   no `main`).

Pronto: as páginas públicas passam a ler do Supabase e as imagens passam
a vir de `https://icmtmaakjucmuzxnofkd.supabase.co/storage/v1/object/public/catalog-public/media/...`.

## Como voltar atrás (rollback)

Apague a variável `VITE_CATALOG_SOURCE` (ou troque para `worker`) no
Cloudflare Pages e faça redeploy. O site volta a ler do Worker na hora —
o Worker, o D1 e o R2 não foram tocados.

## O que NÃO muda nesta etapa

- Orçamentos e área admin continuam no Worker (bases
  `CANONICAL_CATALOG_ADMIN_API_BASE` intactas).
- As capas dos estúdios do Telegram (`/api/telegram-studios/...`)
  continuam servidas pelo Worker.
- Aposentar Worker/D1/R2 é um passo posterior, só depois do site provado
  rodando no Supabase.
