# TONART Studio

Site oficial da Tonecos Studios (estatuetas artesanais sob encomenda): vitrine, catálogo público, conta do cliente e orçamentos.

**Estado verificado em 15/12/2026.** Este README é a fonte única do estado do projeto e de como publicar. Um tema = um documento governante (mapa completo em [docs/README.md](docs/README.md)); todo o resto é histórico e vive no git.

## Estado atual

- **Produção:** Vercel, projeto `tonart-studio-public`, domínio **https://tonartstudio.com.br** (apex; o `www` redireciona 308 para o apex). A face no ar é a landing comercial MVP.
- **Flags de produção:** `VITE_TONECOS_COMMERCIAL_MVP=true` · `VITE_PUBLIC_CATALOG_MVP=false` · `VITE_PREVIEW_READ_ONLY=false` · `VITE_CATALOG_QUOTES_ENABLED=true` · `VITE_CATALOG_SOURCE=worker`.
- **Fonte do catálogo — virada da Fase 4B (decisão registrada em 20/12/2026, plano Cloudflare):** a produção passa a ler os DADOS do catálogo do Worker/D1 (`VITE_CATALOG_SOURCE=worker`); o Supabase segue como GERAL (contas, pedidos, Coins) e como caminho de volta. O portão `scripts/security/catalog-source-gate.mjs` foi re-apontado pra fonte governante no mesmo ato — a troca silenciosa reprova nos dois sentidos.
- **Indexação: sem GO.** O site segue com `noindex` e `robots` bloqueado até autorização expressa do dono. Não virar sem essa autorização.
- **Comércio:** conta e orçamentos ativos; **checkout/pagamento NÃO habilitado** (gates comerciais desligados). As regras de Coins, coleções e entrada são governadas pelo space `sistema-de-coins-tonart`; neste repo fica só o guia de aplicação das settings (ver mapa de documentos).

## Arquitetura — divisão por função (decisão do dono, 13/12/2026)

| Camada | Autoridade vigente |
| --- | --- |
| Dados do catálogo, contas e orçamentos | **Supabase** (projeto `rgsgxrkesreefxttwzlx`): tabelas `public_catalog_*` + RPCs; Auth, `profiles`, `quotes` |
| Imagens e mídia | **Cloudflare**: Worker `tonecos-catalogo-api` + R2 `tonecos-catalogo-media`, servidos ao site por `/catalogo-api/media/...` |
| Masters do acervo (coletor) | **Somente no PC do dono** — nunca em storage público |

- **Quarentena SpecialSTL:** 264 modelos com mídia selada seguem fora do ar, aplicada no Worker; liberação só com render limpo aprovado pelo dono (procedimento no documento do catálogo).
- O Worker/D1 seguem existindo como caminho de volta dos dados. O bucket `catalog-public` do Supabase fica **vazio por desenho** — não apagar o bucket nem as tabelas.
- O publicador do Worker vive no repositório `washingtonmsdj/catalogo`; este repo é o do site.

## Como publicar (deploy)

- O projeto Vercel **não tem conexão com o GitHub** — e religar é estruturalmente impossível sem a conta GitHub `tonecosstudio` como membro do time (plano pago) ou suporte da Vercel. **Não tentar religar.**
- Deploy é **manual, via Vercel CLI**, a partir de uma árvore limpa (worktree pristine, sem vazar `.env.local`): build de prova → deploy → conferir o domínio.
- **Rollback:** promover o deployment anterior no projeto Vercel; ou restaurar as flags e redeployar.

## Desenvolvimento local

- Node 24+ (ver `.nvmrc`). `npm ci` e `npm run dev`.
- `.env.local` (não versionado): `VITE_CATALOG_SOURCE=supabase` e `VITE_CANONICAL_CATALOG_API_BASE=https://tonartstudio.com.br/catalogo-api/` (com a barra final).
- Verificação: `npm run build` (build de prova); `npm run release:verify` para release.

## Documentos governantes

- Regras de trabalho dos agentes: [AGENTS.md](AGENTS.md)
- Identidade e proveniência do catálogo: [docs/IDENTIDADE-E-PROVENIENCIA-CATALOGO.md](docs/IDENTIDADE-E-PROVENIENCIA-CATALOGO.md)
- Catálogo público (arquitetura e carga): [docs/CATALOGO-PUBLICO-ARQUITETURA-E-CARGA.md](docs/CATALOGO-PUBLICO-ARQUITETURA-E-CARGA.md)
- Integração do coletor: [docs/TONART-TELEGRAM-COLLECTOR-INTEGRATION.md](docs/TONART-TELEGRAM-COLLECTOR-INTEGRATION.md)
- Settings comerciais (aplicação): [docs/TONART-COMMERCIAL-SETTINGS-APLICAR.md](docs/TONART-COMMERCIAL-SETTINGS-APLICAR.md)

Nota histÃ³rica: planos e checkpoints antigos sÃ£o histÃ³rico e nÃ£o governam.
