# Catálogo público — arquitetura e carga

**Documento governante do catálogo público** (mapa de fontes únicas em [README.md](README.md)).
Decisão estrutural do dono: 13/12/2026. Estado verificado em 15/12/2026.
Identidade e proveniência dos modelos: [IDENTIDADE-E-PROVENIENCIA-CATALOGO.md](IDENTIDADE-E-PROVENIENCIA-CATALOGO.md).

## 1. Arquitetura — divisão por função

| Função | Onde vive |
| --- | --- |
| **Dados** do catálogo (categorias, franquias, pastas, modelos, imagens como linhas) | **Supabase** (projeto `rgsgxrkesreefxttwzlx`), tabelas `public_catalog_*` + RPCs `public_catalog_*` |
| **Mídia** (capas, galerias, WebPs de exibição) | **Cloudflare**: R2 `tonecos-catalogo-media` servido pelo Worker `tonecos-catalogo-api` |
| **Masters** do acervo (originais do coletor) | **Somente no PC do dono** — nunca sobem para storage público |

- O site lê os **dados** do Supabase (`VITE_CATALOG_SOURCE=supabase`) e monta as URLs de **imagem** na base do Cloudflare, como sempre: `https://tonartstudio.com.br/catalogo-api/media/...`. Zero storage e zero egress de imagem no Supabase.
- O Worker **continua no ar**: é a autoridade de mídia e o caminho de volta dos dados (o D1 não foi apagado). O publicador do Worker vive no repo `washingtonmsdj/catalogo`.
- O bucket `catalog-public` do Supabase (criado pela migration do corte) fica **vazio e sem uso por desenho** — não apagar o bucket nem as tabelas.

## 2. Transporte de mídia (first-party)

- O navegador fala com o endpoint first-party `/catalogo-api/...` do próprio domínio; na Vercel, um adaptador restrito (`api/catalogo-proxy.js`, via rewrite) encaminha para o Worker original. Resolver único do frontend: `src/config/canonical-catalog-endpoint.ts` + `src/services/catalog/public-catalog-gateway.ts`.
- **Rota de mídia:** somente chaves `media/...` verificadas; Range, ETag, HEAD e GET preservados. Chaves inválidas, traversal, Unicode malformado e segmentos indevidos são rejeitados. Os proxies são transporte **GET/HEAD público** — nenhum deles é endpoint de escrita do catálogo, e nenhum encaminha credenciais/cookies.
- **Fichas em revisão fechadas no Worker (decisão do dono, 21/12/2026):** no código, `/api/telegram-studios` responde 404 e `scope=all` devolve só o publicado (`TELEGRAM_PUBLIC_SHOWCASE_ENABLED` e `TELEGRAM_GLOBAL_SCOPE_ENABLED` em `services/catalogo/worker/telegramPublic.ts`). Só vale depois de publicar o Worker, à mão, pela operação `worker-update` do Quality Gate. Desde então ficam sem dados a biblioteca `PublicCatalogApp`, a exportação de previews de `load-public-catalog-to-supabase.mjs` e a conciliação de `catalog_sync_status.py`. A revisão no painel (`telegram-drafts`) não muda.
- **Quarentena SpecialSTL:** as mídias SpecialSTL identificadas (264 modelos) permanecem em quarentena no Worker até aprovação de direitos. Liberação é **por modelo**: entrada em `public-render-approvals.json` (`ownerApproved: true` + evidência + crédito) e novo deploy do Worker. Remover marca d'água é proibido.
- Cache: o Worker usa os próprios `Cache-Control` públicos; a CDN da Vercel cacheia só JSON público 200 de catálogo (nunca erros, cookies, dados de conta ou mídia R2). Erros não são cacheados.
- A correção de HTTP Range e a defesa de parâmetros abusivos vivem **na origem** (Worker); não reimplementar por workaround na Vercel/Pages.

## 3. Registro do corte de 13/12/2026 (dados Worker/D1 → Supabase)

Executado e no ar. Fica como registro de como o estado atual nasceu:

1. **Schema:** migration `supabase/migrations/20261213090000_public_catalog_supabase_cutover.sql` criou as tabelas `public_catalog_*`, o bucket `catalog-public` (vazio por desenho) e as RPCs. Idempotente.
2. **Carga rows-only:** `node scripts/catalog/load-public-catalog-to-supabase.mjs --load --rows-only` exportou o catálogo ao vivo do Worker (2.575 modelos publicados + previews do Telegram) e subiu **só as linhas** — nenhum objeto foi copiado para o Supabase. (O modo sem `--rows-only`, que copiava os WebPs para o bucket, está aposentado.) A `service_role` key só existe no terminal, no ato — nunca em arquivo, chat ou commit.
3. **Virada da leitura:** `VITE_CATALOG_SOURCE=supabase` nas variáveis do **projeto Vercel** `tonart-studio-public` + deploy manual via CLI. (Versões antigas deste roteiro citavam o Cloudflare Pages neste passo — a virada real foi na Vercel.)
- **Baseline pós-corte (travada):** categorias 7 · franquias 256 · pastas 1.013 · modelos 6.837 (2.575 publicados + 4.262 previews) · imagens 2.679 · RPC `public_catalog_categories` total = **2.575** · registros `org-*` = 0.
- **Rollback do corte:** voltar `VITE_CATALOG_SOURCE` para `worker` (ou remover) e redeployar — o Worker/D1/R2 não foram tocados.

### 3.1 Correção de 16/12/2026 — a carga respeita a quarentena SpecialSTL (defeito-raiz do M8)

A carga de 13/12 escreveu os 264 modelos `confirmed` da quarentena SpecialSTL como publicados: a API do Worker os lista (o selo vive no gateway e na mídia, não na API) e o loader não consultava a quarentena. O ato do M8 (decisão do dono, 16/12/2026) apaga as linhas atuais; esta correção fecha a raiz pra nenhuma carga futura as ressuscitar:

- `scripts/catalog/load-public-catalog-to-supabase.mjs` (restaurado — a remoção na limpeza B6 era indevida: este documento e o cabeçalho da migration do corte o prescrevem como a carga do segmento baseline) filtra os modelos bloqueados na **exportação** e de novo na **carga** (um diretório de exportação pré-correção, ou retomado de checkpoint antigo, não ressuscita selado). Linhas de imagem dos bloqueados caem junto.
- O conjunto bloqueado é **derivado**, nunca lista à mão: `deriveQuarantineBlockedCatalogModelIds` em `scripts/security/catalog-public-media-approval-policy.mjs` = `confirmed` de `specialstl-quarantine.json` menos os liberados modelo a modelo por `public-render-approvals.json` (a liberação só vale quando a chave aprovada é exatamente a registrada como `replacement.approvedImageStorageKey`; manifesto inconsistente lança e a carga para — fail-closed). Testes: `scripts/security/catalog-public-media-approval-policy.test.mjs`.
- A carga org-* (§4) **não** é vetor deste defeito: ela só escreve linhas `org-*` derivadas do manifesto do coletor, e o conjunto da quarentena é de IDs `mdl_*` — espaços disjuntos, provado na extração (`01_extract` lê `org_models`). A guarda anti-selo dela (§4.2) é de outro selo (hashes de mídia selada do coletor) e segue como está. A rotina de delta nunca re-roda a carga integral (§4.5/rotina de delta) e não toca a quarentena em nenhuma camada.
- Ordem segura dos atos: o DELETE do M8 pode ir antes ou depois desta correção pousar — com ela, o DELETE é definitivo; sem ela, é paliativo até a próxima carga cheia do segmento baseline.

## 4. Carga do catálogo organizado (org-*) — roteiro governante

Carga dos **20.743 modelos organizados** no app do coletor (prefixo `org-*`), sobre a baseline da §3. Preparada em 14/12/2026; a execução é despacho próprio e só dispara com o portão da §4.1 verde. Total esperado ao fim: RPC = **23.318** (2.575 + 20.743).

**Pacote de execução (scripts):** cópia canônica na VM em `~/workspace/telegram-collector-analysis/site-export-coletor/pacote-execucao/` (`01_extract` → `02_generate` → `03_upload_r2` → `04_load_supabase` → `05_verify`); a cópia do PC em `C:\Users\ordax\site-export-exec\` é byte-idêntica (sha256 do `04_load_supabase.py` conferido nas duas pontas: `5f445d3054391aca544686699c1d5b0d5502b4a2519d1b2bf17a4d97dfa11acd`).
⚠️ **Nunca usar o diretório `site-export-exec/dryrun04/` da VM como fonte da carga** — o manifesto de lá é antigo. A carga usa os arquivos frescos do PC, conferidos por sha256 no Passo 1.

### 4.1 Portão (tudo verdade, senão NÃO dispara)

1. **Upload das imagens completo e verificado no PC:** `python C:\Users\ordax\site-export-exec\03_upload_r2.py --verify` com **faltando = 0 · divergente = 0** sobre o conjunto publicável inteiro (112.292 objetos sob `media/h/`).
2. **Nenhuma outra frente escrevendo no Supabase.**
3. **Baseline ainda travada:** o `--reconcile` pré-carga (Passo 3) tem que ler `org-*` = 0 e RPC = 2.575. Se `org-*` > 0 antes de começar, PARAR e investigar — algo já carregou parcialmente.

### 4.2 Manifesto corrente (fingerprints no PC, diretório de exportação do coletor)

| Arquivo | Bytes | sha256 |
| --- | --- | --- |
| `models.jsonl` | 29.044.328 | `d12b51b148bd22a02c62065cf229673f4be50765fd03ebefddce279b2aab6a7b` |
| `variants.jsonl` | 23.182.659 | `7aa7b25c0be62dd0cac589bf0113fb4efc9fda7edeb28956cece91269b67c2b1` |
| `sealed-only-hashes.json` | 1.020 | `1047f2f5a844559c8fdd8b17336b62cc38cb44751bc2ca22873608ecc7434f17` |

Corte do manifesto: 15 categorias · 1.804 franquias · 14.145 pastas · 20.743 modelos · 46.426 imagens limpas · 1.385 modelos com franquia de fallback · 15 hashes só-selados (as variantes seladas são podadas antes de montar capas/imagens — vazamento de selado é impossível por desenho: a guarda fail-closed do loader aborta antes de construir as linhas).

### 4.3 Sequência exata

Diretório de trabalho da carga na VM (novo, dedicado): `~/workspace/telegram-collector-analysis/site-carga-exec/`. Scripts sempre da cópia canônica.

- **Passo 1 — Montar o diretório:** trazer os 3 arquivos do PC (via Meu PC MCP, `read_file_base64 --save-to` paginado) e conferir os sha256 contra a tabela da §4.2. Divergência = o manifesto mudou → PARAR, re-rodar o dry-run (Passo 2) e só prosseguir se os 6 alvos continuarem PASS; se os alvos mudarem, a carga volta para a coordenação. O diretório contém **só** os 3 arquivos: `registry.json` e `load-checkpoint.json` **não podem** existir antes da primeira carga (são o estado de retomada/rollback que a própria carga cria).
- **Passo 2 — Dry-run (portão local):** `python3 <pacote>/04_load_supabase.py --dir . --dry-run` → exigido `DRY-RUN PASS` (exit 0), 6 alvos OK e `imagens=46426 imagens_puladas_sem_variante=0`. Qualquer `DIVERGE` ou puladas > 0 → PARAR. Nunca editar os `TARGETS` do script para forçar PASS.
- **Passo 3 — Foto pré-carga:** `python3 <pacote>/04_load_supabase.py --dir . --reconcile` → registrar a saída inteira no relatório de execução. Esperado: baseline da §3 com `org-*` = 0 e RPC = 2.575 (os `DIVERGE` impressos são contra o pós-carga, esperados aqui).
- **Passo 4 — A carga:** `python3 <pacote>/04_load_supabase.py --dir .` — antes do primeiro upsert, o script grava `registry.json` (âncora do rollback; **não apagar nem editar**). Upserts em lotes de 200: categories → franchises → folders → models → images (≈ 419 POSTs), com `load-checkpoint.json` atualizado a cada lote. Linhas finais obrigatórias: `VERIFICACAO: modelos org-* no Supabase = 20743` e `imagens de org-* = 46426`, **exit 0**. Se cair no meio: rodar o **mesmo** comando de novo, no mesmo diretório — o checkpoint retoma sem somar em dobro. Nunca duas cargas em paralelo.
- **Passo 5 — Reconcile (assert principal):** `--reconcile` com **exit 0**: `modelos org-*: 20743 OK` · `imagens org-*: 46426` · `RPC total 'all': 23318 OK`. Totais secundários esperados: models **27.580** · images **49.105**.
- **Passo 6 — Verificação por amostras:** `python3 <pacote>/05_verify.py --dir .` → modelo org-* resolve na RPC, galeria ≥ 1, página da categoria ≥ 1 item com `nextCursor: True`.
- **Passo 7 — Fechamento:** relatório de execução com as saídas dos Passos 3–6 e os fingerprints usados. **Manter** `registry.json` e `load-checkpoint.json` no diretório até o fechamento formal (são o rollback). Fora deste roteiro: a virada de produção do site e qualquer mexida no R2 são despachos próprios.

### 4.4 Rollback da carga

Quando: reconcile com `DIVERGE` persistente após retomada limpa, `05_verify` reprovando, ou decisão da coordenação.
Comando (mesmo diretório, `registry.json` intacto): `python3 <pacote>/04_load_supabase.py --dir . --rollback` — apaga os modelos `org-*` do registry (imagens em cascata), apaga pastas/franquias/categorias registradas como novas e restaura o `model_count` das que colidiam.
**Asserts pós-rollback:** `--reconcile` lendo `org-*` = 0, imagens org-* = 0, RPC = **2.575** e tabelas na baseline da §3. Se o rollback cair no meio, rodar de novo (idempotente).
**O rollback da carga NÃO toca o R2** — os objetos `media/h/...` são endereçados por conteúdo e seguem válidos para uma nova tentativa. Remover objetos do bucket é decisão separada, nunca automática.

### 4.5 Regras que não se quebram

- Uma carga por vez; sempre no mesmo diretório, do início ao fim.
- `registry.json`/`load-checkpoint.json`: não apagar, não editar, não mover.
- Dry-run `DIVERGE` ou `imagens_puladas_sem_variante > 0` = manifesto errado/incompleto: parar e voltar para a coordenação. Não ajustar alvos.
- A chave do Supabase nunca aparece em comando, log ou relatório.
- As contagens deste roteiro valem para o manifesto da §4.2. Manifesto novo = preparação nova (dry-run + fingerprints novos, registrados em adendo datado a este documento).

## 5. Endurecimento da leitura pública (16/12/2026)

Migration `supabase/migrations/20261216193000_public_catalog_preview_leak_hardening.sql` (aplicação é ato nomeado da fila; até lá vale o estado anterior):

- **Leitura direta das tabelas de modelos/imagens: revogada.** `public_catalog_models` e `public_catalog_images` não têm mais `grant select` nem policy pública pra `anon`/`authenticated` — a policy antiga (`using (true)`) entregava pelo PostgREST **todas as colunas das 4.262 linhas de preview** (nome, descrição, `search_text`, `cover_storage_key`, objeto `telegram_preview` inteiro) a qualquer um com a chave publicável. Policy restante nas duas tabelas: só `service_role` (a carga escreve por ela e não é afetada). Categorias/franquias/pastas seguem com leitura pública: guardam só agregados pré-computados e não alcançam linhas de preview.
- **As RPCs públicas são a única porta** — e, pra não dependerem do grant revogado, `public_catalog_page`, `public_catalog_recent`, `public_catalog_model` e `public_catalog_gallery` viraram `SECURITY DEFINER` (idioma das RPCs de pagamento/notificações de 15/12), devolvendo exatamente as projeções de antes.
- **`public_catalog_recent` filtra preview** (`telegram_preview is null`, paridade com o Worker) e a **`public_catalog_page` global anula `cover_storage_key`** nas linhas de preview (idem Worker; a capa do preview é só o thumb dentro do objeto `telegram_preview`). A exibição de previews na busca global ("Em revisão") segue sendo desenho de produto.
- **Duas RPCs estreitas substituem as duas leituras diretas legítimas:** `public_catalog_sitemap_slugs()` (slugs publicados; o gerador do sitemap não lê mais a tabela) e `public_catalog_published_count()` (contagem de publicados pro analytics do admin — a contagem direta antiga incluía os previews: 27.565 × 23.303).
- **Follow-up de grant (migration `20261216194500_public_catalog_published_count_execute_grant_hardening.sql`):** a `20261216193000` concedeu `EXECUTE` da `public_catalog_published_count()` só a `authenticated`, mas não revogou o grant padrão do Postgres pra `PUBLIC` (e havia grant explícito a `anon`) — o `anon` executava a contagem, contra o desenho (quem chama é o analytics do admin, autenticado). O follow-up revoga `EXECUTE` de `PUBLIC` e de `anon` (revogar só de `anon` não basta: o `=X` de `PUBLIC` o cobre por herança) e mantém `authenticated`/`service_role`. A `public_catalog_sitemap_slugs()` NÃO é tocada: o grant a `anon` dela é por desenho (o gerador do sitemap chama com a chave publicável). **Regra de autoria:** toda migration que cria função confere o ACL resultante pós-apply — `EXECUTE` pra `PUBLIC` é o default silencioso do Postgres, não uma decisão.

## 6. Casca servida da página de modelo — meta por modelo e 404 real (17/12/2026)

O site é SPA: o rewrite catch-all da Vercel servia o mesmo `index.html` pra toda rota — as 23.039 páginas de modelo tinham título/descrição/`og:image` genéricos no HTML servido e slug inexistente respondia 200 (soft-404; auditoria `SITE-SAUDE-PRODUCAO-2026-12-17`, anomalias A1/A2). A correção é uma função de borda estreita, sem SSR e sem camada de dados nova:

- **`api/modelo-shell.js`** intercepta só `/modelos/:slug` (rewrite no `vercel.json` antes do catch-all; a lista `/modelos` e todas as outras rotas seguem na casca pura). Ela lê o modelo pela **mesma RPC pública** que o SPA usa (`public_catalog_model`, chave publicável — a mesma leitura que o gerador de sitemap já faz no build) e injeta no `<head>` da casca os valores que o próprio SPA renderiza via `SEOHead`: título `<nome> — TONART Studio`, descrição (a do modelo, truncada em 160), Open Graph/Twitter, canonical pro apex, `og:type=product` e JSON-LD `Product` **sem `offers`** (o catálogo público não publica preço; orçamento é por solicitação).
- **`og:image` é a capa do modelo** (`/catalogo-api/media/...`, base canônica) só quando a chave passa pela política de mídia pública (`catalog-public-media-approval-policy.mjs`) — a mesma que decide se o proxy serve os bytes: capa de modelo em quarentena SpecialSTL nunca vira `og:image` (cai pra imagem genérica da loja). Sem capa válida, o bloco genérico do build fica intacto.
- **Slug sem modelo = 404 real** com a casca (o SPA renderiza o estado "não encontrado" dele). Leitura do catálogo indisponível (erro/rede/sem configuração) degrada pra casca pura com 200 — o comportamento anterior é o piso, nunca uma queda nova; a falha é logada só com o status.
- Cache: navegador sempre revalida (`no-store`); CDN guarda a casca com meta por 300 s (`Vercel-CDN-Cache-Control`, o mesmo TTL que o `catalogo-proxy` aplica aos metadados públicos de modelo). 404 não é cacheado.
- A casca lida é o `dist/index.html` do próprio deployment (embarcado na função via `includeFiles`), ou seja, os bytes exatos que o catch-all serviria — a injeção é só no `<head>`; corpo e scripts são intocados e o `noindex` de hold, quando presente, é preservado.

## 7. Coleções indexáveis — a seção /colecoes é vitrine pública (decisão do dono, 17/12/2026)

> Numeração: este é o §7 porque o ato da casca servida da página de modelo (mesma leva de 17/12/2026) grava o §6 neste documento. Aplicado antes dele, este texto entra no fim do arquivo e a numeração se mantém na composição dos dois atos.

A auditoria de saúde de produção de 17/12/2026 (`SITE-SAUDE-PRODUCAO-2026-12-17`, anomalia A3) achou a seção `/colecoes` fora do Google por duas camadas — `Disallow: /colecoes` no robots de release e `X-Robots-Tag: noindex` em `/colecoes` e `/colecoes/:path*` no `vercel.json` — embora a seção exista, responda 200 e seja vitrine. **Decisão do dono (17/12/2026): liberar — a seção é vitrine pública e indexa como o resto da loja.** O ato é pequeno e separado do ato da casca (§6):

- **Robots:** o gerador (`scripts/seo/generate-public-index.mjs`, `renderRobots`) não emite mais `Disallow: /colecoes` no modo release. O modo hold (pré-release) segue `Disallow: /` integral, intocado.
- **Header:** saem do `vercel.json` os blocos amplos `/colecoes` e `/colecoes/:path*`. **Ficam** os blocos próprios das rotas transacionais `/colecoes/:slug/assinar` e `/colecoes/:slug/comprar` — assinatura e compra seguem `noindex` por desenho, agora só pela regra específica delas. `/admin`, `/minha-conta`, `/planos` e todos os demais `noindex`/`Disallow` ficam como estavam: a decisão é só sobre a vitrine de coleções.
- **Sitemap:** `/colecoes` entra nas rotas estáticas (`PUBLIC_STATIC_PATHS`, 7 → 8) e nasce o filho `sitemap-colecoes.xml` com `/colecoes/<slug>` de cada coleção pública. A fonte é a superfície pública da própria seção — a tabela `collections` lida com a chave publicável sob o predicado exato da policy `tonart_collections_public_read` (`is_active AND status = 'active'`, repetido como filtro explícito na leitura): exatamente as linhas que a vitrine pública renderiza, nenhuma outra. Contagem é data-driven e a geração falha fechada se a leitura vier vazia, como já fazia com modelos e categorias. Total esperado do sitemap: o total anterior + 1 (índice da seção) + N (coleções ativas na leitura do build).
- **Fora do ato:** as páginas de personagem dentro da coleção (`/colecoes/:slug/:characterId`) perdem o `noindex` junto (caíam no bloco amplo), mas **não** entram no sitemap — a página pública canônica do personagem é a do modelo (`/modelos/<slug>`, já listada).

## 8. Caminho crítico da vitrine — LCP fora da cadeia serial (21–22/12/2026)

A vitrine pública (Home e `/modelos`) é medida pela régua do lançamento (Slow 4G, mediana de 3): **M2 LCP da Home ≤ 4,0s · M3 ≥6 capas da vitrine ≤ 5,0s · M4 LCP de `/modelos` ≤ 4,5s**. O defeito medido em produção era a **ordem** de carga, não o peso: bundle → chunk da página → leitura do catálogo → render → só então a imagem da capa, que é o elemento LCP das duas páginas. O contrato vigente tira cada elo dessa série:

- **Chunks críticos em paralelo:** no flavor comercial, o build injeta `modulepreload` dos chunks do shell comercial, da home e de `/modelos` (com a closure de imports) + `preconnect` da origem de dados no `index.html` (plugin em `vite.config.ts`).
- **Leitura disparada na avaliação do shell:** entrando por `/`, o shell comercial dispara `public_catalog_recent` (24) via `prefetch-landing-recent`; entrando por `/modelos` **sem query string**, dispara a primeira página agrupada (36) via `prefetch-catalog-models`. Cada página consome a promise uma única vez (`take*Prefetch`, frescor máx. 30s) **somente** sob as condições exatas que o prefetch representa (Home: a query da vitrine; `/modelos`: escopo padrão, primeira página, sem cursor) — qualquer filtro, busca ou virada de página faz a leitura própria, como antes. Sem gateway configurado ou com a mídia em revisão, o prefetch fica inerte e a página mantém o comportamento anterior.
- **Imagem disparada na chegada do dado:** resolvida a leitura, o prefetch injeta `rel="preload" as="image" fetchpriority="high"` (`preload-catalog-image`, uma vez por URL) das capas que a página está prestes a renderizar — Home: as 3 primeiras capas da vitrine, **após** o filtro de exclusões editoriais (`HOME_EXCLUDED_MODEL_IDS`, fonte única no módulo do prefetch); `/modelos`: a capa canônica do 1º grupo (fundo do cabeçalho) + as capas leves (`thumb`) dos 2 primeiros grupos, resolvidas pela mesma função da grade (`thumbCoverKey`, fonte única no gateway). A imagem baixa em paralelo com o render em vez de esperar por ele.
- **Desde 23/12/2026 (site único):** a home não pré-carrega capas do catálogo, porque a imagem principal dela é própria, e `/modelos` não tem mais capa de fundo no cabeçalho. O restante desta seção vale igual.
- **Render sem espera preguiçosa:** as 6 capas da vitrine da Home são `eager` (a 1ª com `fetchPriority="high"`) e a primeira fileira da grade de `/modelos` (2 primeiros grupos) é `eager` + `fetchPriority="high"`; o fundo do cabeçalho de `/modelos` segue `fetchpriority="high"`.

A correção de 21/12 (preload de chunks + prefetch da Home) não bastou: a re-medição de 22/12 pós-disparo mediu M2 15,01s · M3 15,56s · M4 17,22s (mediana, condições literais da régua, do PC do dono) com o elemento LCP ainda uma capa do catálogo — faltavam o prefetch de `/modelos` e o elo dado→imagem, que esta seção registra. Ganho só se declara com re-medição pós-merge na mesma régua; enquanto M2/M3/M4 não aprovarem, vale o veto ao anúncio no Instagram.

## 9. Gestão pelo painel do admin (migration aplicada em 22/12/2026)

A migration `20261222210000_tonart_admin_order_progress_and_catalog.sql` permite ocultar, renomear e destacar modelos em `/painel/catalogo`.

- **Ocultar** tira o modelo de `public_catalog_models` e guarda a linha e as imagens inteiras em `public_catalog_hidden`; mostrar devolve tudo. As contagens de categorias, franquias e pastas acompanham.
- **Renomear** grava em `public_catalog_overrides`. O nome antigo continua achando o modelo na busca.
- **Destacar** grava em `public_catalog_featured` (até 12) e faz `public_catalog_recent` trazer os destaques antes dos recentes.
- **Cargas:** gatilhos em `public_catalog_models` e `public_catalog_images` impedem que uma carga traga de volta um modelo oculto ou desfaça um nome corrigido.
- **Conferência da carga (§4.3):** modelos ocultos não estão na tabela pública. Com N ocultos, `VERIFICACAO` e `--reconcile` leem N a menos; some `select count(*) from public_catalog_hidden` antes de tratar como falha. A carga regrava os agregados com os números do manifesto, então as contagens voltam a incluir os ocultos até o próximo ajuste.
- **Quarentena:** este recurso é editorial e não substitui o bloqueio da §3.1.
