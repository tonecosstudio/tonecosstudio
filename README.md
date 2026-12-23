# TONART Studio

Site oficial da Tonecos Studios (estatuetas artesanais sob encomenda): vitrine, catálogo público, conta do cliente e orçamentos.

**Estado verificado em 15/12/2026.** Este README é a fonte única do estado do projeto e de como publicar. Um tema = um documento governante (mapa completo em [docs/README.md](docs/README.md)); todo o resto é histórico e vive no git.

## Estado atual

- **Produção:** Vercel, projeto `tonart-studio-public`, domínio **https://tonartstudio.com.br** (apex; o `www` redireciona 308 para o apex). A face no ar é a landing comercial MVP.
- **Flags de produção:** `VITE_TONECOS_COMMERCIAL_MVP=true` · `VITE_PUBLIC_CATALOG_MVP=false` · `VITE_PREVIEW_READ_ONLY=false` · `VITE_CATALOG_QUOTES_ENABLED=true` · `VITE_CATALOG_SOURCE=supabase`.
- **Prévia de nova identidade:** `/home-rank` (home), `/home-rank/catalogo` (lista, versões do personagem e peça), `/home-rank/orcamento`, `/home-rank/entrar`, `/recuperar-senha`, `/conta`, `/minhas-pecas`, `/assinar`, `/desejos`, `/colecoes` (todas as coleções), `/como-funciona`, `/contato`, `/termos` e `/privacidade`, mais o painel do admin em `/home-rank/admin`. Código em `src/pages/home-rank/`, `src/components/home-rank/` e `src/services/collector/`. As páginas `/home-rank*` levam `noindex` (`vercel.json`) até a troca. A home em `/` não mudou; a troca depende de aprovação do dono. As páginas de conta seguem a flag `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE` e ficam abertas só no ambiente local. A conta tem seções em `/home-rank/conta/:secao` (pedidos, estante, colecoes, avisos, coins, rank, dados), montadas em `src/components/home-rank/account/`; no ambiente local ela mostra uma conta fictícia, marcada como "Dados de exemplo". O pedido abre em `/home-rank/conta/pedidos/:pedido`, com as mesmas regras de cobrança da tela antiga (`payment-step.ts`). A lista de desejos (`/home-rank/desejos`), as buscas recentes e o último rank visto ficam só no aparelho do visitante (`localStorage`). As peças recortadas `public/home-rank/corte-*.webp` vêm das fotos reais de entregas. O texto de Termos e Privacidade fica só em `src/config/legal-content.ts`, lido pelas páginas atuais e pelas novas; a lógica de recuperação de senha, em `src/hooks/auth/useTonecosPasswordRecovery.ts`. O link do e-mail de recuperação ainda abre em `/recuperar-senha`.
- **Coleções com calendário:** a Tonart monta em `/home-rank/admin/colecoes` (ou pelo Catálogo e pela página da peça, no botão de coleção) até 12 personagens, um por mês, com lançamento, dia limite, vagas, preço próprio opcional (os preços de coleção são para pagamento no Pix; uma peça avulsa sai por R$ 300) e personagem em segredo. O cliente vê em `/home-rank/colecoes/:slug`, assina em `/home-rank/assinar?colecao=...` e acompanha na conta. As regras de mês ficam em `src/services/collections/collection-calendar.ts`; a produção de cada mês, em "Mês a mês". Usa as tabelas que já existiam (`collections`, `subscriptions`, `subscription_deliveries`, `cycles`). O checkout antigo de coleções continua desligado e ignora o preço próprio de `plan_prices`.
- **Migration aplicada em 22/12/2026:** `supabase/migrations/20261223090000_tonart_coins_on_quotes.sql` (Coins no restante dos pedidos, cashback com validade, devolução ao encerrar). Depende das três de 20261222. Regras, ativação e proposta de Termos em `docs/TONART-COINS.md`. O uso pelo cliente começa desligado (`coins_quotes_enabled`).
- **Migration aplicada em 22/12/2026:** `supabase/migrations/20261222230000_tonart_collections_calendar.sql`. Depende da 20261222210000.
- **Ranks por pontos (decisão do dono, 22/12/2026):** 100 pontos por peça mais 1 por real; peça antiga sem valor conta como R$ 300. Vale nas páginas `/home-rank*`; as telas antigas ainda contam peças até a troca. Regras e formas de pagamento das coleções (mensal e de uma vez) ficam em `system_settings` e são editadas em `/home-rank/admin/regras`, junto com as faixas de entrada e as regras de Coins.
- **Troca para a nova identidade:** uma variável de build, `VITE_TONART_RANK_SITE=true`, sem mudança de código. Os endereços (antes e depois), os desvios do site anterior e o destino depois do login ficam só em `src/config/rank-routes.ts`. Ligada, a nova identidade assume os endereços que o site já usa (`/`, `/modelos`, `/universo/:universo`, `/colecoes`, `/minha-conta`, `/login`...), as páginas anteriores desviam para a equivalente e o painel novo fica em `/painel`; `/admin` continua com as ferramentas que só existem lá. O build recusa a troca sem `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE=true`. Voltar atrás: remover a variável e publicar, ou promover o deploy anterior.
- **Preço no Pix e no cartão:** todo preço da loja é no Pix; no cartão o cliente paga a taxa. As taxas por parcela ficam na chave `card_installment_rates` de `system_settings`, editadas em `/home-rank/admin/calculadora`, e a conta é uma só (`src/services/pricing/card-price.ts`) para o admin e o cliente. O cartão só aparece no site depois de ligado ali. A leitura pública depende de `supabase/migrations/20261223120000_tonart_card_installment_rates.sql`, **preparada, NÃO aplicada**. A Stripe não parcela no Brasil (conferido na documentação dela em 22/12/2026); 6x e 10x pedem outra operadora.
- **Painel do admin:** `/home-rank/admin` (hoje, pedidos, catalogo, colecoes, clientes, coins, registros, calculadora, regras) e `/home-rank/admin/pedidos/:pedido`. Página em `src/pages/home-rank/AdminDeskPage.tsx`, telas em `src/components/home-rank/admin/`, serviços em `src/services/admin/desk/`. Reaproveita as RPCs que já existiam para orçamento, entrada, comprovante e Coins, e passa pelo mesmo `AdminAccessGate`. A conferência de comprovantes não depende de `VITE_TONECOS_SUBSCRIPTIONS_ENABLED`. Em localhost abre com dados fictícios, marcados como "Dados de exemplo". O endereço `/admin/colecionadores` leva para `/home-rank/admin/registros`; as demais telas de `/admin` continuam no lugar.
- **Migration aplicada em 22/12/2026:** `supabase/migrations/20261222210000_tonart_admin_order_progress_and_catalog.sql` (etapa e rastreio dos pedidos, peça entregue na estante, ocultar, renomear e destacar modelos). Depende da 20261222180000.
- **Migration aplicada em 22/12/2026:** `supabase/migrations/20261222180000_tonart_collector_pieces_and_requests.sql` (peças do colecionador, registro de compras antigas e pedidos de coleção).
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
