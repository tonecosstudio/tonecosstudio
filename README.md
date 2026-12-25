# TONART Studio

Site oficial da Tonecos Studios (estatuetas artesanais sob encomenda): vitrine, catálogo público, conta do cliente e orçamentos.

**Estado verificado em 15/12/2026.** Este README é a fonte única do estado do projeto e de como publicar. Um tema = um documento governante (mapa completo em [docs/README.md](docs/README.md)); todo o resto é histórico e vive no git.

## Estado atual

- **Produção:** Vercel, projeto `tonart-studio-public`, domínio **https://tonartstudio.com.br** (apex; o `www` redireciona 308 para o apex). A loja é um site só: `src/main.tsx` abre `TonecosCommercialApp`.
- **Flags de produção:** `VITE_TONECOS_COMMERCIAL_MVP=true` · `VITE_PUBLIC_CATALOG_MVP=false` · `VITE_PREVIEW_READ_ONLY=false` · `VITE_CATALOG_QUOTES_ENABLED=true` · `VITE_CATALOG_SOURCE=supabase`.
- **Site único (decisão do dono, 23/12/2026):** uma home e uma identidade. O site anterior e o painel original que não estava em uso saíram do código; o histórico está no git (antes de 23/12/2026).
- **Endereços:** ficam só em `src/config/rank-routes.ts`: `/`, `/modelos`, `/universo/:universo`, `/colecoes`, `/como-funciona`, `/solicitar-orcamento`, `/minha-conta/:secao`, `/minhas-pecas`, `/assinar`, `/desejos`, `/contato`, `/termos`, `/privacidade`, `/login`, `/recuperar-senha` e `/painel`. O mesmo arquivo leva os endereços antigos (inclusive `/home-rank/*`, que o banco ainda grava nos avisos) à página atual. Código em `src/pages/HomeRank.tsx`, `src/pages/home-rank/`, `src/components/home-rank/` e `src/services/collector/`.
- **Contas de clientes:** abrem com `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE=true`. Sem ela não há cadastro nem área do cliente, mas `/login` e `/recuperar-senha` funcionam para a equipe e o orçamento segue por e-mail. No ambiente local ficam abertas, com dados fictícios marcados como "Dados de exemplo".
- **No aparelho do visitante (`localStorage`):** desejos, buscas recentes e último rank visto. As peças recortadas `public/home-rank/corte-*.webp` vêm de fotos reais de entregas. O texto de Termos e Privacidade fica só em `src/config/legal-content.ts`.
- **Um painel só:** `/painel`. As ferramentas de uso eventual (rascunhos do Telegram, revisão de fotos, ofertas, Black Friday) ficam em `/painel/ferramentas/:ferramenta`. Todo endereço `/admin/...` leva à página equivalente, pela tabela de `src/config/rank-routes.ts`.
- **Outra entrada:** `VITE_PUBLIC_CATALOG_MVP=true` publica a biblioteca somente leitura de `catalogo.tonartstudio.com.br` (`PublicCatalogApp`), sem conta nem compra.
- **Coleções com calendário:** a Tonart monta em `/painel/colecoes` (ou pelo Catálogo e pela página da peça, no botão de coleção) até 12 personagens, um por mês, com lançamento, dia limite, vagas, preço próprio opcional (os preços de coleção são para pagamento no Pix; uma peça avulsa sai por R$ 300) e personagem em segredo. O cliente vê em `/colecoes/:slug`, assina em `/assinar?colecao=...` e acompanha na conta. As regras de mês ficam em `src/services/collections/collection-calendar.ts`; a produção de cada mês, em "Mês a mês". Usa as tabelas que já existiam (`collections`, `subscriptions`, `subscription_deliveries`, `cycles`).
- **Migration aplicada em 22/12/2026:** `supabase/migrations/20261223090000_tonart_coins_on_quotes.sql` (Coins no restante dos pedidos, cashback com validade, devolução ao encerrar). Depende das três de 20261222. Regras, ativação e proposta de Termos em `docs/TONART-COINS.md`. O uso pelo cliente começa desligado (`coins_quotes_enabled`).
- **Migration aplicada em 22/12/2026:** `supabase/migrations/20261222230000_tonart_collections_calendar.sql`. Depende da 20261222210000.
- **Ranks por pontos (decisão do dono, 22/12/2026):** 100 pontos por peça mais 1 por real; peça antiga sem valor conta como R$ 300. Regras e formas de pagamento das coleções (mensal e de uma vez) ficam em `system_settings` e são editadas em `/painel/regras`, junto com as faixas de entrada e as regras de Coins.
- **Preço no Pix e no cartão:** todo preço da loja é no Pix; no cartão o cliente paga a taxa. As taxas por parcela ficam na chave `card_installment_rates` de `system_settings`, editadas em `/painel/calculadora`, e a conta é uma só (`src/services/pricing/card-price.ts`) para o admin e o cliente. O cartão só aparece no site depois de ligado ali. A leitura pública depende de `supabase/migrations/20261223120000_tonart_card_installment_rates.sql`, aplicada. A Stripe não parcela no Brasil (conferido na documentação dela em 22/12/2026); 6x e 10x pedem outra operadora.
- **Painel do admin:** `/painel` (hoje, pedidos, clientes, registros, catalogo, colecoes, coins, calculadora, regras, ferramentas), `/painel/pedidos/:pedido` e `/painel/clientes/:cliente`. Página em `src/pages/home-rank/AdminDeskPage.tsx`, telas em `src/components/home-rank/admin/`, serviços em `src/services/admin/desk/`. Reaproveita as RPCs que já existiam para orçamento, entrada, comprovante e Coins, e passa pelo mesmo `AdminAccessGate`. Em localhost abre com dados fictícios, marcados como "Dados de exemplo". Tem moldura própria (`AdminShell.tsx`), sem o cabeçalho e o rodapé da loja, e uma busca geral (Ctrl+K).
- **Clientes e Coins no painel:** `/painel/clientes` filtra por situação, rank e Coins, e `/painel/clientes/:cliente` reúne pedidos, estante, coleções, extrato e anotação da equipe. A situação do cliente é calculada em `src/services/admin/desk/customers.ts`, a partir da fase dos pedidos. Coins, rank e cidade na lista, extrato completo e anotações dependem de `supabase/migrations/20261225090000_tonart_admin_customers.sql`, aplicada em 24/12/2026; sem ela o painel avisa e usa as leituras que já existiam.
- **Migration aplicada em 22/12/2026:** `supabase/migrations/20261222210000_tonart_admin_order_progress_and_catalog.sql` (etapa e rastreio dos pedidos, peça entregue na estante, ocultar, renomear e destacar modelos). Depende da 20261222180000.
- **Migration aplicada em 22/12/2026:** `supabase/migrations/20261222180000_tonart_collector_pieces_and_requests.sql` (peças do colecionador, registro de compras antigas e pedidos de coleção).
- **Indexação: sem GO.** O site segue com `noindex` e `robots` bloqueado até autorização expressa do dono. Não virar sem essa autorização.
- **Comércio:** conta e orçamentos ativos; **checkout/pagamento NÃO habilitado** (gates comerciais desligados). As regras de Coins, coleções e entrada são governadas pelo space `sistema-de-coins-tonart`; neste repo fica só o guia de aplicação das settings (ver mapa de documentos).

## Arquitetura — divisão por função (decisão do dono, 13/12/2026)

| Camada                                 | Autoridade vigente                                                                                                          |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Dados do catálogo, contas e orçamentos | **Supabase** (projeto `rgsgxrkesreefxttwzlx`): tabelas `public_catalog_*` + RPCs; Auth, `profiles`, `quotes`                |
| Imagens e mídia                        | **Cloudflare**: Worker `tonecos-catalogo-api` + R2 `tonecos-catalogo-media`, servidos ao site por `/catalogo-api/media/...` |
| Masters do acervo (coletor)            | **Somente no PC do dono** — nunca em storage público                                                                        |

- **Quarentena SpecialSTL:** 264 modelos com mídia selada seguem fora do ar, aplicada no Worker; liberação só com render limpo aprovado pelo dono (procedimento no documento do catálogo).
- O Worker/D1 seguem existindo como caminho de volta dos dados. O bucket `catalog-public` do Supabase fica **vazio por desenho** — não apagar o bucket nem as tabelas.
- O publicador do Worker vive no repositório `washingtonmsdj/catalogo`; este repo é o do site.

## Como publicar (deploy)

- O projeto Vercel **não tem conexão com o GitHub** — e religar é estruturalmente impossível sem a conta GitHub `tonecosstudio` como membro do time (plano pago) ou suporte da Vercel. **Não tentar religar.**
- Deploy é **manual, via Vercel CLI**, a partir de uma árvore limpa (worktree pristine, sem vazar `.env.local`): build de prova → deploy → conferir o domínio.
- **Rollback:** promover o deployment anterior no projeto Vercel; ou restaurar as flags e redeployar.

## Desenvolvimento local

- Node 24+ (ver `.nvmrc`). `npm ci` e `npm run dev`: abre a loja, com os padrões de `vite.config.ts` (`DEV_DEFAULTS`).
- `.env.local` (não versionado): `VITE_CATALOG_SOURCE=supabase` e `VITE_CANONICAL_CATALOG_API_BASE=https://tonartstudio.com.br/catalogo-api/` (com a barra final).
- Verificação: `npm run build` (build de prova); `npm run release:verify` para release.

## Documentos governantes

- Regras de trabalho dos agentes: [AGENTS.md](AGENTS.md)
- Identidade e proveniência do catálogo: [docs/IDENTIDADE-E-PROVENIENCIA-CATALOGO.md](docs/IDENTIDADE-E-PROVENIENCIA-CATALOGO.md)
- Catálogo público (arquitetura e carga): [docs/CATALOGO-PUBLICO-ARQUITETURA-E-CARGA.md](docs/CATALOGO-PUBLICO-ARQUITETURA-E-CARGA.md)
- Integração do coletor: [docs/TONART-TELEGRAM-COLLECTOR-INTEGRATION.md](docs/TONART-TELEGRAM-COLLECTOR-INTEGRATION.md)
- Settings comerciais (aplicação): [docs/TONART-COMMERCIAL-SETTINGS-APLICAR.md](docs/TONART-COMMERCIAL-SETTINGS-APLICAR.md)

Nota histórica: planos e checkpoints antigos são histórico e não governam.
