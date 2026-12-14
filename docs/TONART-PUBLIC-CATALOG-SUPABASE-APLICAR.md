# Catálogo público no Supabase — passo a passo para aplicar

Decisão do dono em 13/12/2026: migrar os DADOS do catálogo público do
site do Cloudflare (Worker `tonecos-catalogo-api` + D1) para o Supabase
(projeto `icmtmaakjucmuzxnofkd`), com DIVISÃO POR FUNÇÃO e sem pagar
nada:

- **Dados no Supabase:** tabelas `public_catalog_*` + funções RPC.
- **Imagens no Cloudflare:** as URLs de mídia continuam sendo as do
  Worker/R2 que o site já usa hoje (`/catalogo-api/media/...`). Zero
  storage e zero egress de imagem no Supabase.
- **Masters do coletor:** só no PC, como sempre.

O Worker **continua no ar** como caminho de volta — nada é apagado
nesta etapa. O bucket `catalog-public` (criado pela migration) fica
**vazio e sem uso** neste desenho — não apague o bucket nem as tabelas.

São 3 passos:

## Passo 1 — Criar o schema no Supabase (SQL Editor)

> Status em 13/12/2026: **já aplicado** (tabelas existem, 0 linhas).
> As instruções ficam para o caso de um projeto novo.

1. Abra o Supabase do projeto TONART → **SQL Editor**.
2. Cole TODO o conteúdo do arquivo
   `supabase/migrations/20261213090000_public_catalog_supabase_cutover.sql`
   do repositório `tonecosstudio` e clique em **Run**.
3. Ele cria as tabelas `public_catalog_*`, o bucket público
   `catalog-public` (que fica vazio neste desenho) e as funções
   `public_catalog_*` que o site chama.
   Pode rodar de novo sem estragar nada (é idempotente).

## Passo 2 — Carregar os dados, SOMENTE as linhas (terminal, no PC)

No PowerShell, dentro da pasta do repositório `tonecosstudio`:

```powershell
npm ci   # só na primeira vez, se as dependências ainda não estiverem instaladas
$env:SUPABASE_SERVICE_ROLE_KEY = "<cole aqui a service_role key do projeto>"
node scripts/catalog/load-public-catalog-to-supabase.mjs --load --rows-only
Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY
```

- A `service_role` key fica em Supabase → **Project Settings → API**.
  Cole só no terminal, **nunca** em arquivo, chat ou commit.
- O `--rows-only` é o ponto do desenho: o script exporta o catálogo ao
  vivo do Worker (2.575 modelos publicados + previews do Telegram) e
  sobe **só as linhas**. NENHUM objeto é copiado para o Supabase — as
  linhas guardam as mesmas chaves `media/...` e o site monta as URLs
  de imagem na base do Cloudflare, como já faz hoje.
- Ele é retomável: se cair no meio, rode o mesmo comando de novo — ele
  continua de onde parou (checkpoints em `tmp/public-catalog-export/`).
- No fim ele verifica sozinho: contagens do Supabase × contagens da
  exportação e um teste das funções com a chave pública.
- (O modo antigo, `node ... --load` sem `--rows-only`, também copiava
  os objetos WebP de exibição para o bucket `catalog-public`. Não use:
  foi substituído pela divisão por função.)

## Passo 3 — Virar a chave no site (Cloudflare Pages)

1. Cloudflare Pages → projeto do site → **Settings → Environment
   variables** (Production).
2. Adicione: `VITE_CATALOG_SOURCE` = `supabase`.
3. Faça um novo deploy (Deployments → Retry/redeploy, ou um push qualquer
   no `main`).

Pronto: as páginas públicas passam a ler os DADOS do Supabase e as
imagens continuam vindo do Cloudflare
(`https://tonartstudio.com.br/catalogo-api/media/...`), exatamente
como hoje.

## Como voltar atrás (rollback)

Apague a variável `VITE_CATALOG_SOURCE` (ou troque para `worker`) no
Cloudflare Pages e faça redeploy. O site volta a ler tudo do Worker na
hora — o Worker, o D1 e o R2 não foram tocados.

## O que NÃO muda nesta etapa

- Todas as imagens (capas, galerias e capas dos estúdios do Telegram em
  `/api/telegram-studios/...`) continuam servidas pelo Worker/R2.
- Orçamentos e área admin continuam no Worker (bases
  `CANONICAL_CATALOG_ADMIN_API_BASE` intactas).
- O bucket `catalog-public` fica vazio/sem uso — não apagar.
- Aposentar o Worker/D1 é um passo posterior, só depois do site provado
  rodando com os dados no Supabase. O R2 (imagens) NÃO entra nessa
  aposentadoria neste desenho.
