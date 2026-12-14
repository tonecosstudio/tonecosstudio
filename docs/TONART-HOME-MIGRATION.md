# TONART — Migração da Home (concept → repo)

Data: 2026-12-07. Branch no PC: `fix/vercel-public-project-git-deploy`
(ramo com trabalho em andamento — PublicSiteApp e Vercel — não tocado aqui).
Nenhum commit, push, merge ou deploy feito nesta migração.

## 1. O que foi migrado (estrutura correta do projeto)

A Home pública é `src/pages/LandingPage.tsx`, rota `/` em
`src/PublicSiteApp.tsx` (entrada somente leitura, `main.tsx`).
Nada foi colado como um HTML único: cada seção é um componente React
em `src/components/arcade/`, no padrão de `CollectorBenefits.tsx` e
`ArcadeLayout.tsx` (Bebas Neue nos títulos grandes, Press Start 2P só
nos micro-rótulos/títulos de seção, Tailwind + `hsl(var(--gold-accent))`,
ícones `lucide-react`, rotas em `src/config/routes.ts`).

Novos arquivos:

- `src/components/arcade/HomeHowItWorks.tsx` — seção “COMO FUNCIONA”
  (4 passos genéricos do pedido, sem valor, prazo, entrada ou Coins).
- `src/components/arcade/HomeUniverses.tsx` — seção “UNIVERSO TONART”
  (3 cartões que só apontam para rotas de catálogo já existentes:
  `/universo`, `/modelos`, `/catalogo`).
- `src/components/arcade/HomeHowItWorks.test.tsx`
- `src/components/arcade/HomeUniverses.test.tsx`

Alterado:

- `src/pages/LandingPage.tsx` — importa as duas seções e as renderiza
  depois da vitrine (modelos recentes do gateway canônico) e antes do
  bloco comercial (`CollectorBenefits`) e do CTA final. Hero, aviso
  “EM CONSTRUÇÃO”, vitrine e CTA final intactos.

Não tocado (trabalho em andamento de outro fluxo): `src/main.tsx`,
`src/config/canonical-catalog-endpoint.*`,
`scripts/security/assert-*.mjs`, `docs/VERCEL_HOSTING_MIGRATION.md`,
`src/PublicSiteApp.tsx` (não versionado).

## 2. SSOT aplicada nesta migração

- Nenhum preço, data, entrega ou depoimento inventado. As seções novas
  não publicam valores: valor e prazo são confirmados no orçamento
  (linguagem já usada em `CollectorBenefits`).
- Sem “+700 peças”, sem nível NOVATO, sem “mais pedidos”, sem contador
  de moedas como saldo, sem linguagem interna (“Central”) no público.
- Sem imagens novas: imagens públicas só entram pelo manifesto de
  renders aprovados (`src/services/catalog/public-render-approvals.json`);
  zero registros = zero imagens. As seções novas não usam imagens.
- Pixel/2D (Press Start 2P) só nos micro-rótulos e no
  `ArcadeSectionTitle`, como o projeto já faz. Títulos grandes em
  Bebas Neue. Fontes do concept (Chakra Petch/Oswald/Barlow) não foram
  adicionadas — o `index.html` do projeto carrega Inter, Playfair
  Display, Press Start 2P e Bebas Neue.

## 3. Registro de conflitos — concept × padrão do projeto

O concept não foi migrado 1:1. Onde houve conflito, seguiu-se o padrão
do projeto e o item ficou pendente de decisão do dono. Nada foi
improvisado para encaixar.

- C1 — Entrada escalonada (R$ 50/100/200 só Pix) × entrada fixa R$ 50.
  O repo apresenta a entrada como R$ 50 fixos em `CollectorBenefits.tsx`
  (com teste que afirma o cálculo) e as regras comerciais são autoridade
  do Supabase `system_settings` (ver `.env.example`), nunca constantes
  no bundle do navegador. A regra escalonada é decisão comercial, não
  layout: precisa de decisão do dono + atualização do serviço comercial
  e do teste antes de ir para a Home.
  **Resolvido em 06/12/2026 (decisão do dono, aplicada na Fase 2
  abaixo): a regra vigente é a entrada escalonada** — R$ 50 até
  R$ 500, R$ 100 de R$ 501 a R$ 1.500 e R$ 200 acima de R$ 1.500,
  só Pix. O R$ 50 fixo acima é o registro do conflito como ele foi
  encontrado na auditoria; não é mais a regra.
- C2 — Simulador de Coins / cashback 5%/7%/8% / teto 40% / Akatsuki
  (R$ 300/750/1.350/2.400). Na Home pública esses conteúdos estão
  desligados por gate (`VITE_TONECOS_COINS_ENABLED=false`,
  `PUBLIC_COLLECTIONS_ENABLED=false`,
  `PUBLIC_SUBSCRIPTIONS_ENABLED=false`) e o teste
  `src/pages/LandingPage.readonly.test.tsx` afirma a ausência de
  “Pré-venda TONART” e “TONART Coins” na Home pública. Não migrado.
- C3 — Hero “PRESS START” piscando. Não existe esse componente no repo.
  O hero oficial tem typewriter com cursor piscando e o aviso
  “EM CONSTRUÇÃO” (restaurado em `a2c63209`). Não alterado.
- C4 — Vitrine com 8 modelos fixos + preços SSOT. A Home pública é
  orientada a dados: vitrine vem do gateway canônico do catálogo
  (`listRecent`, 6 cartões) e preços são dado comercial, não copy da
  Home. Fixar 8 modelos com preços no `LandingPage` seria hardcode.
  A seleção de personagem existe como rota (`/selecionar-personagem`,
  comercial) e o catálogo público usa `/universo/:theme/:franchise/:character`.
- C5 — Sons de fliperama / interruptor de áudio (tecla M). Não há
  padrão de SFX arcade no projeto; o único áudio é de notificação ao
  cliente (`ProgressNotification.tsx`). Sem padrão, sem toggle.
- C6 — Entregas / carrossel de depoimentos. Não existe fonte de
  depoimentos em `src/` (zero ocorrências de “depoimento”) nem
  aprovação de mídia para fotos dos destaques do Instagram. Depoimento
  e foto só entram com fonte aprovada (direct como SSOT + manifesto
  de mídia aprovada). Não migrado.
- C7 — “502 pedidos catalogados”. Sem fonte no repo (zero ocorrências).
  O número vem da Central/Instagram OS, não do site. Não publicado.
- C8 — Paleta do protótipo `prototipos/tonart-arcade/index.html`
  (azul-noite/vermelho/ciano) × paleta canônica (preto + dourado
  `--gold-accent: 45 90% 55%`). O protótipo não é o padrão; a migração
  segue a paleta canônica da Home.

## 4. Pendente de decisão do dono

1. Confirmar a regra de entrada (escalonada × R$ 50 fixo) e onde ela
   vive (Supabase `system_settings` + serviço comercial).
   **Decidido em 06/12/2026: vale a entrada escalonada** (R$ 50 até
   R$ 500, R$ 100 de R$ 501 a R$ 1.500, R$ 200 acima de R$ 1.500,
   só Pix), aplicada na Fase 2 abaixo.
2. Autorizar a liberação de Coins/Akatsuki na Home pública (gates +
   testes) — hoje é comercial, não público.
3. Decidir sobre PRESS START piscando no hero (troca o hero oficial).
4. Decidir fonte de depoimentos/entregas e aprovação das fotos antes
   de qualquer galeria pública.
5. Decidir se/quando publicar a contagem de pedidos (“502 pedidos
   catalogados”) e qual a fonte canônica dela no site.

## 5. Como rodar / ver localmente (no PC do dono)

```powershell
cd C:\Users\ordax\Documents\GitHub\tonecosstudio
# Entrada do site público é escolhida por flags em main.tsx.
# O .env.local.template não define VITE_TONART_PUBLIC_SITE_MVP,
# então rode o PublicSiteApp com as flags explícitas:
npx cross-env VITE_TONART_PUBLIC_SITE_MVP=true VITE_PUBLIC_CATALOG_MVP=true VITE_PREVIEW_READ_ONLY=true VITE_TONECOS_COMMERCIAL_MVP=false VITE_CATALOG_QUOTES_ENABLED=false VITE_TONECOS_COINS_ENABLED=false VITE_TONECOS_SUBSCRIPTIONS_ENABLED=false npm run dev
# Abrir http://localhost:5173/ (a Home é a LandingPage).
```

Verificação:

```powershell
npm run typecheck:app
npx eslint src/components/arcade/HomeHowItWorks.tsx src/components/arcade/HomeUniverses.tsx src/components/arcade/HomeHowItWorks.test.tsx src/components/arcade/HomeUniverses.test.tsx src/pages/LandingPage.tsx
npx vitest run src/components/arcade/HomeHowItWorks.test.tsx src/components/arcade/HomeUniverses.test.tsx src/pages/LandingPage.readonly.test.tsx src/PublicSiteApp.test.tsx
npm run build
```

---

## Fase 2 — Sistema novo da TONART aplicado (2026-12-07)

Aplicado no projeto local, sem commit/push/merge/deploy. SSOT: direct do
Instagram para datas/valores/entrega; decisões do dono (06/12/2026) para as
regras comerciais. Nenhum valor comercial vive como constante no navegador:
tudo é lido de `system_settings` no Supabase, com falha fechada.

### O que mudou

- **Entrada escalonada (C1).** `calculateDepositForPrice(total, settings)` em
  `src/services/pricing/pricing-settings-service.ts`: até R$ 500 → R$ 50;
  R$ 501 a R$ 1.500 → R$ 100; acima de R$ 1.500 → R$ 200. Chaves novas
  `deposit_tier_1_max_price`, `deposit_tier_1_amount`,
  `deposit_tier_2_max_price`, `deposit_tier_2_amount`, `deposit_tier_3_amount`.
  Sem as faixas, vale `default_deposit_amount`. `CollectorBenefits` mostra as
  faixas e o simulador de saldo usa a faixa. Re-exportado em
  `usePricingSettings` e `src/lib/services/pricingService.ts`.
- **Coins (C2).** Novas chaves `coins_cashback_base_percent` (5),
  `coins_cashback_collector_percent` (7), `coins_cashback_legend_percent` (8),
  `coins_usage_cap_percent` (40), `coins_plan_bonus_per_piece` (10). Novo
  serviço `src/services/coins/coins-rules-service.ts` (fail-closed, cache de
  5 min) + hook `useCoinsRules` + simulador `CoinsSimulator` dentro do artigo
  de Coins da Home (ainda sob o gate público existente — nada foi furado).
  Níveis: SEM NÍVEL 0 peças 5%, ENTUSIASTA 1 peça 5%, COLECIONADOR 3 peças 7%,
  GUARDIÃO 6 peças 7% + voto, LENDA 12 peças 8%, MESTRE 24 peças 8% +
  desconto em extras + frete grátis, IMORTAL 36 peças 8% + brinde. Akatsuki
  continua no sistema de coleções (dados no banco); `PUBLIC_COLLECTIONS_ENABLED`
  não mudou.
- **PRESS START (C3).** Linha `PRESS START — INSERT COIN` no hero, fonte
  Press Start 2P, novo `@keyframes press-start-blink` (opacidade) em
  `src/index.css`, parado com `prefers-reduced-motion`. Typewriter e
  "EM CONSTRUÇÃO" mantidos.
- **Vitrine (C4).** `src/services/catalog/home-featured-models.json`
  (manifesto vazio) + `orderFeaturedFirst` — modelos do manifesto primeiro,
  resto na ordem do gateway. Sem modelos/preços fixos no código.
- **Sons (C5).** Pendente — não há padrão de áudio no projeto; nada inventado.
- **Depoimentos (C6).** `src/services/content/approved-testimonials.json`
  (5 depoimentos transcritos do conceito) + `HomeTestimonials` na Home após
  "Como Funciona": 1 card visível, setas, 5 bolinhas, contador `1 / 5`,
  avanço automático de 6 s com pausa em hover/foco e sem avanço com movimento
  reduzido. Sem depoimento aprovado, a seção não renderiza. Sem fotos: nenhum
  render aprovado no catálogo.
- **"502 pedidos" (C7).** Omitido — sem fonte no repo/banco.
- **Paleta (C8).** Preto + dourado canônico em tudo.

### Admin

`Admin > Configurações` ganhou 5 campos de faixas de entrada na seção de
preços e uma seção nova **TONART Coins** (5 campos), com validação em
conjunto na hora de salvar (tudo ou nada por grupo) e a grade de abas
ampliada para 7 colunas. As chaves novas entram na allowlist de
`system-settings-service.ts` e são validadas por `normalizeSystemSettings`.

### Banco — PENDENTE, decisão do dono

O código lê as 10 chaves novas, mas **o banco ainda não tem os valores**.
`docs/TONART-COMMERCIAL-SETTINGS.sql` traz os upserts prontos com os valores
SSOT — o dono aplica pelo SQL Editor do Supabase ou por Admin > Configurações.
Nada foi aplicado ao banco nesta fase. Sem os valores, a Home usa a entrada
única e o simulador de Coins não calcula (mostra "valores em atualização").

### Pendente (decisão do dono)

1. Aplicar o SQL (ou preencher em Admin > Configurações).
2. Liberar as coleções públicas (`PUBLIC_COLLECTIONS_ENABLED`) para a Akatsuki
   aparecer com preços de plano.
3. Sons estilo arcade — sem padrão no projeto; aguardar decisão.

---

## Fase 3 — Nova Home (`/nova-home`), página separada (2026-12-07)

Mudança de escopo do dono (07/12/2026, 20:05): parar o trabalho na
LandingPage atual imediatamente. A Home pública (`/`, `LandingPage.tsx`)
fica intacta — as mudanças das Fases 1–2 nela foram revertidas
(`git checkout HEAD -- src/pages/LandingPage.tsx src/pages/LandingPage.readonly.test.tsx`;
`git diff` dos dois arquivos vazio ao final). O concept completo vive
numa página nova, rota separada `/nova-home`, com componentes próprios
em `src/components/nova-home/`, sem tocar nos componentes da Home atual.
Reforço do dono: a página nova é fiel ao concept, sem diluir e sem cortar
seção por gate — os gates de lançamento não se aplicam a ela (C9).

Correção às seções 1 e "Fase 2" acima: `LandingPage.tsx` NÃO renderiza
mais `HomeHowItWorks`/`HomeUniverses`/`HomeTestimonials` nem a linha
PRESS START — essas seções vivem agora só na `/nova-home`. O que as
seções 1 e 2 dizem sobre a LandingPage descreve o estado antes desta
reversão.

### Rota

- `PUBLIC_ROUTES.novaHome = "/nova-home"` em `src/config/routes.ts`;
  incluída no conjunto `PUBLIC` de `src/config/catalog-public-mvp.ts`
  (para o `CatalogPublicMvpGate` não dar 404); lazy import + `<Route>`
  em `src/PublicSiteApp.tsx` e em `src/App.tsx`.
- Ver em `http://localhost:8080/nova-home` (host Vite já rodando na
  8080, sem reinício).

### O que foi aplicado (fiel ao concept, SSOT)

- **Hero** (`NovaHomeHero.tsx`): `PRESS START — INSERT COIN` piscando
  (keyframes `press-start-blink` em `src/index.css`, parado com
  `prefers-reduced-motion`), preto/dourado, "Desde 2017", "502 pedidos
  catalogados" (C13), "1/6 · 1/10 — escalas e outras", "Todo o Brasil —
  envio", CTAs para `#personagens` e `#como-funciona`, interruptor
  ÁUDIO LIGADO/DESLIGADO + tecla M.
- **Sons** (`useArcadeSounds.ts`, C10): WebAudio sintetizado, sem arquivo
  de áudio — blip ao passar, jingle ao selecionar, ticks na roleta,
  moeda no pedido; `AudioContext` só após o primeiro gesto; preferência
  em `localStorage` (`tonart-arcade-sound`); tecla M fora de campos de texto.
- **Vitrine Arcade** (`NovaHomeShowcase.tsx`): 8 modelos do manifesto
  (Wolverine R$ 250, Batman R$ 250, Superman R$ 250, Mulher Maravilha
  R$ 500 1/8 29 cm, Kratos R$ 315, Magneto R$ 380, Professor Xavier
  R$ 490, Thanos R$ 880 — preços sem frete, SSOT do direct), filtros
  Todos/Marvel/DC/Games, roleta, setas ◀ ▶ com wrap-around, contador
  `n / N`, entrada Pix calculada com `calculateDepositForPrice`, botão
  direct `https://ig.me/m/tonecosstudios`. Sem foto por personagem
  (C12): sem render aprovado por personagem; painel estilizado com a
  inicial, sem foto errada. Barras de atributos ilustrativos omitidas
  (C11): valores não constam nos briefings SSOT.
- **Como Funciona** (`HomeHowItWorks.tsx`, prop nova opcional
  `depositTiers`): 4 fases; com as faixas, o passo 2 mostra a entrada
  escalonada R$ 50/100/200 só via Pix. Sem a prop, mantém o texto
  genérico (a Home atual não mostra valores).
- **Universos** (`HomeUniverses.tsx`): Anime e mangá → `#colecao-akatsuki`;
  Games e fantasia → `/universo`; Ver todos os modelos → `/modelos`.
- **Akatsuki** (`NovaHomeAkatsuki.tsx`): 4 planos do manifesto —
  avulso R$ 300, trimestral R$ 750 (3 peças, +30 Coins), semestral
  R$ 1.350 (6, +60), completa R$ 2.400 (12, +120); botão direct por plano.
- **Coins + simulador**: `CoinsSimulator.tsx` e `CollectorBenefits.tsx`
  na página nova (simulador com cashback 5%/7%/8%, teto 40%, restante
  antes do envio). `CollectorBenefits` com `coinsAvailable={false}` —
  o `PublicSiteApp` não tem rota `/moedas`, então o link vira
  "Consultar meus Coins" → `/contato?assunto=coins`.
- **Níveis** (`NovaHomeLevels.tsx`): 6 níveis via `levelForPiecesReceived`
  (Entusiasta 1, Colecionador 3, Guardião 6 + voto, Lenda 12, Mestre 24 +
  desconto em extras + frete grátis, Imortal 36 + brinde); sem regras,
  "Níveis em atualização".
- **Entregas** (`HomeTestimonials.tsx`, `id="entregas"`): carrossel
  "Quem recebeu, recomenda" com os 5 depoimentos transcritos do concept,
  sem datas, sem "Registradas na Central". Sem fotos: nenhum render
  aprovado (`approved-public-renders.json` com 0 registros).
- **Condições** (`NovaHomeTerms.tsx`): seção recolhida (`<details>`) no
  final com as condições sensíveis (faixas, restante antes do envio,
  7 dias, desistência vira Coins, cashback, teto 40%, sem anual/indicação/
  foto); sem os valores, "Condições em atualização".

### Fallback local (sem Supabase, por enquanto)

- `src/services/commercial/tonart-commercial-fallback.json/.ts`:
  manifesto versionado com as regras de Coins, as faixas de entrada, os
  4 planos Akatsuki e o `showcase` com os 8 modelos (validação: exatamente
  8, universo válido, preço > 0; `getLocalFallbackShowcase()`).
- `coins-rules-service.ts` reescrito: `fetchCoinsRulesWithSource()` tenta
  o banco primeiro e cai para o fallback com `log.warn` (leitura falha,
  erro ou chaves ausentes); valor presente inválido falha fechado
  (`log.error` + throw). `fetchCoinsRules()` restaurado.
- `pricing-settings-service.ts`: `readDepositTiersWithFallback()` +
  `depositTiersSource` (`"supabase" | "local-fallback"`).
- `useCoinsRules.ts` retorna `{ rules, source }`.
- `FallbackNotice.tsx`: "Fonte temporária: valores locais — as regras
  ainda não estão no banco. O orçamento confirma cada caso." — exibido
  no simulador, em `CollectorBenefits`, nos níveis e nas condições
  quando a fonte é o fallback.

### Conflitos novos (continuação de C1–C8)

- C9 — Gates de lançamento não se aplicam à página nova (decisão do
  dono): a página nova exibe o concept completo; os gates continuam
  valendo para a Home atual (`/`).
- C10 — Sons: sem padrão de áudio no projeto; implementado WebAudio
  sintetizado conforme o concept (C5 resolvido dessa forma na página nova).
- C11 — Barras de atributos ilustrativos omitidas: valores não constam
  nos briefings SSOT e o artefato do concept não pôde ser lido diretamente.
- C12 — Vitrine sem fotos: sem render aprovado por personagem no
  catálogo; painel estilizado, sem foto errada.
- C13 — "502 pedidos catalogados" publicado na página nova por decisão
  explícita do dono (fonte: Central/Instagram OS); C7 fica resolvido
  para a página nova.

### Verificação (07/12/2026, no PC)

- Prettier: exit 0 (38 arquivos; re-checagem dos 7 arquivos corrigidos
  depois: exit 0).
- Typecheck (`npm run typecheck:app`): exit 0 após corrigir 2 erros
  (`settings` possivelmente indefinido em `CollectorBenefits.tsx`;
  `settingValues` possivelmente nulo em `coins-rules-service.ts` —
  o `set()` dentro do `forEach` perdia o narrowing do `let`).
- ESLint (38 arquivos): exit 0.
- Vitest: lote 1 (9 arquivos) exit 0 — 90 testes; lote 2 (8 arquivos)
  exit 0 — 21 testes. Total 111 testes. As 5 falhas iniciais eram
  matcher de teste (regex com maiúscula, texto que se repete em mais
  de um card), não bug de componente.
- Build (`npm run build`): exit 0 ("✓ built in 9m 4s").
- Ao vivo no host `http://localhost:8080/nova-home`: HTTP 200; módulos
  transformados servem os marcadores (`PRESS START`, `502`,
  `ESCOLHA SEU PERSONAGEM`, dados do `showcase` com Wolverine/Thanos/R$ 880).

### Pendente (decisão do dono / sem fonte)

1. Fotos reais por personagem na vitrine e galeria de entregas — só com
   render aprovado no manifesto de mídia aprovada.
2. Barras de atributos — só com valores definidos pelo dono (não há
   valores SSOT).
3. Aplicar as chaves comerciais no Supabase (`TONART-COMMERCIAL-SETTINGS.sql`)
   para a página sair do fallback local — o aviso de fallback some sozinho.
4. Rota `/moedas` no site público, para o link "Consultar meus Coins"
   apontar para o lugar certo (hoje vai para `/contato?assunto=coins`).

## Fase 4 — Minha Conta (`/nova-home/minha-conta`) — 2026-12-08

Página da conta do colecionador na nova home, com dados de exemplo
marcados. Sem commit, push, merge ou deploy. Home atual (`/`) intacta.

### Arquivos criados

- `src/pages/NovaHomeAccount.tsx` + `src/pages/NovaHomeAccount.test.tsx`
- `src/components/nova-home/NovaHomeAccountOverview.tsx` — resumo:
  perfil, etapas do pedido, foto da bancada, últimos Coins, Akatsuki 4/12.
- `src/components/nova-home/NovaHomeAccountOrders.tsx` — pedidos e etapas.
- `src/components/nova-home/NovaHomeAccountCoins.tsx` — saldo e extrato.
- `src/components/nova-home/NovaHomeAccountLevels.tsx` — níveis e cashback.
- `src/components/nova-home/NovaHomeAccountData.tsx` — dados cadastrais.
- `src/components/nova-home/NovaHomeAccountStepper.tsx` +
  `NovaHomeAccountStepper.test.tsx` — etapas de produção.
- `src/services/account/tonart-account-example.json/.ts/.test.ts` —
  dados de exemplo e validação (imagens devem começar com `/nova-home/`).

### Rota e links

- Rota `novaHomeAccount: "/nova-home/minha-conta"` em `src/config/routes.ts`.
- Links: `NovaHome.tsx:71` (seção "Sua conta") e `:283` ("Conta" na barra
  móvel fixa); `NovaHomeCoins.tsx:334-338` ("Ver minha conta ▸").

### Dados de exemplo (marcados, fictícios)

- `tonart-account-example.json`: `status: "EXEMPLO — DADOS FICTÍCIOS"`.
- Perfil: 11 peças recebidas (nível Guardião), 164 Coins, cashback 7%;
  Akatsuki 4/12; pedido Zoro em produção (etapa pintura).
- Imagens: `public/nova-home/conta-producao.webp` (721.640 bytes) e
  `public/nova-home/conta-colecao.webp` (616.994 bytes), transferidas do
  concept e conferidas por SHA-256. Referenciadas como
  `/nova-home/conta-*.webp` no JSON de exemplo.

### Verificação (2026-12-08, no PC)

- Typecheck (`npm run typecheck:app`): exit 0.
- ESLint (14 arquivos da conta + rotas + NovaHome): exit 0.
- Vitest (3 arquivos, 14 testes): exit 0; repetido apos o Prettier, 14/14.
- Build (`npm run build`): exit 0 (built in 22.98s).
- Ao vivo no host `http://localhost:8080/nova-home/minha-conta`: HTTP 200;
  `/nova-home` continua 200; `git diff` de `LandingPage.tsx` vazio.

### Pendências

1. Ligar a conta aos dados reais (hoje só o exemplo fictício marcado).
2. `computer_transfer_begin` no PC devolve "too many active transfers"
   (travado por ~30 min em 08/12/2026) — as imagens desta fase entraram
   pelo fallback base64 em partes via `computer_text_write` + decodificação
   no PC, com SHA-256 conferido; reavaliar o transfer antes da próxima
   leva de imagens.

## Correção de fidelidade — chrome do concept (2026-12-08)

Verificação ao vivo no host (`http://localhost:8080/nova-home`, Chrome
headless via CDP): as seções estavam fiéis ao space (hero, vitrine com os
8 modelos e preços, universos, 4 fases, Akatsuki, entregas, Coins +
simulador, CTA, termos), mas a página abria e fechava com o chrome do
site antigo — não com o do concept. O dono: "não está igual, está podre".

### O que estava diferente

1. **Topo**: `ArcadeNavView` global (INÍCIO / UNIVERSO / CATÁLOGO /
   CATÁLOGO EM ORGANIZAÇÃO / A IDENTIFICAR / CONTATO + botão CATÁLOGO),
   com logo em serifa — em vez do HUD do concept (logo TON ART em Oswald,
   Início / Personagens / Como funciona / Coleções / Entregas / Coins &
   Níveis, contador × 00, ÁUDIO, "Pedir a minha").
2. **Rodapé**: `ArcadeFooterView` global — "Atendimento em preparação.
   Esta prévia não recebe solicitações." — contradizendo os CTAs da página.
   O concept fecha com logo, frase da loja e INSTAGRAM → @TONECOSSTUDIOS.
3. **Hero**: contador e áudio moravam no hero; no concept ficam no header.
4. **Barra móvel (≤960px)**: `grid-cols-[1fr_1fr_1fr_1fr_1.25fr]` sem
   `minmax(0, …)` — "PERSONAGENS" (min-content ~95px) estourava a coluna
   de ~65px e o último item ("Pedir ▸") saía cortado à direita em 390px.
5. **Primeira pintura lenta no host dev**: ~55–85 s de tela preta
   ("Carregando catálogo") até o chunk lazy carregar — o Vite dev
   transforma o app inteiro sob demanda e o PC estava carregado. Não é
   defeito da página: o build de produção não tem esse custo (verificar
   com `vite preview` antes de concluir).

### Correção (sem commit, push, merge ou deploy; home atual intacta)

- `src/components/nova-home/NovaHomeHeader.tsx` — HUD do concept (sticky,
  borda dourada, logo TON ART, navegação das seções, contador decorativo,
  interruptor de áudio, "Pedir a minha"). `sectionBase="/nova-home"` na
  conta faz os links apontarem para `/nova-home#seção`.
- `src/components/nova-home/NovaHomeFooter.tsx` — rodapé do concept.
- `NovaHomeHero.tsx` — contador e áudio saíram do hero (só PRESS START);
  seção ganhou `id="inicio"` para o link "Início".
- `NovaHome.tsx` / `NovaHomeAccount.tsx` — renderizam header + footer do
  concept; barra móvel virou `flex` com `overflow-x-auto` (nada cortado).
- `PublicSiteApp.tsx` — `PublicSiteChrome` (usa `useLocation`): nas rotas
  `/nova-home*` passa `nav={null} footer={null}` ao `ArcadeFrame`
  (scanlines/grid de fundo continuam); nas demais rotas, chrome global
  igual. Segue o precedente do `ArcadeFrame` para `arcadeLab`.
- Testes: `NovaHomeHeader.test.tsx` (novo), `NovaHomeHero.test.tsx`,
  `NovaHome.test.tsx`, `NovaHomeAccount.test.tsx` e
  `PublicSiteApp.test.tsx` (chrome global presente em `/`, ausente em
  `/nova-home*`).

### Pendências desta correção

1. Primeira pintura no host dev continua lenta (ver item 5 acima) — é
   custo do modo dev, não da página; confirmar no `vite preview`.
2. Console mostra `ERR_CONNECTION_REFUSED` + "Erro ao buscar configurações
   de preços" sem Supabase (fallback local funciona e o aviso "Fonte
   temporária" aparece por desenho); some quando o SQL comercial for
   aplicado.

## Retomada 08/12/2026 — verificação pós-correção do chrome (PC voltou online)

- Host 8080 estava fora do ar após a queda do PC; dev server religado
  (processo tonecos-dev-host-8080-20261208, Vite pronto em 227 s).
- Prettier (11 arquivos), typecheck, ESLint: exit 0.
- Vitest (5 arquivos): 20/20 após 2 correções SÓ no teste
  `NovaHome.test.tsx` — a expectativa estava defasada da correção do
  chrome: (1) faltava `"inicio"` na lista de seções (o hero ganhou
  `id="inicio"` como âncora do link "Início" do header); (2) "Feito à
  mão" passou de 2 para 3 ocorrências (marquee duplica 2x + 1x no novo
  rodapé). Nenhum componente foi alterado para passar no teste.
- Build: exit 0 (1m10s; refeito em 27s após o fix da barra móvel).
- CDP ao vivo (1440px + 390px, /nova-home e /nova-home/minha-conta):
  header do concept (TONART, nav das seções, × 00 decorativo, ÁUDIO,
  Pedir a minha) e rodapé do concept confirmados no texto renderizado;
  chrome global ausente nas rotas /nova-home\* (`globalChrome: false`);
  sem overflow horizontal; seções na ordem inicio → informacoes;
  conta com Guardião 11/12, 164 Coins e Zoro.
- Divergência encontrada na re-verificação: a barra móvel era `flex` com
  `overflow-x-auto` — "Conta" terminava em 420px e "Pedir" em 514px num
  viewport de 390px, fora da vista. Corrigido em `NovaHome.tsx` para a
  grade do space (`1fr 1fr 1fr 1fr 1.5fr`, fonte 11px): após o fix,
  "Pedir" termina em 382px. O título da vitrine no local ("Escolha o
  personagem, a gente constrói a peça") confere com o space — o marcador
  "ESCOLHA SEU PERSONAGEM" do script CDP estava desatualizado.
- `vite preview` (porta 4173): /nova-home 200 em ~190 ms — a primeira
  pintura lenta é custo do modo dev, não da página.
- Console segue com `ERR_CONNECTION_REFUSED` + "Erro ao buscar
  configurações de preços" sem Supabase (fallback local por desenho).
- Console segue com `ERR_CONNECTION_REFUSED` + "Erro ao buscar
  configurações de preços" sem Supabase (fallback local por desenho).

## Fase 5 — Fase C: a Nova Home vira a home principal (2026-12-08)

Unificação de roteamento/shell (direção do dono 08/12/2026: um só site/
sistema). Sem mudar valores/regras (SSOT), sem Supabase, sem commit, push,
merge ou deploy.

### O que mudou

- `/` passa a servir a Nova Home (hero PRESS START, Personagens, Como
  Funciona, Universos, Akatsuki, Coins, Entregas, Minha Conta). A Home
  antiga (`LandingPage`, "EM CONSTRUÇÃO") continua em `/landing`, intacta
  (`git diff` de `LandingPage.tsx` vazio).
- `/nova-home` redireciona para `/`; `/nova-home/minha-conta` redireciona
  para `/minha-conta`. Links antigos não quebram.
- `/minha-conta` é a nova rota canônica da conta de exemplo (antes
  `/nova-home/minha-conta`).
- Um só shell: o header e o rodapé do concept valem em todo o site
  público. O chrome global antigo só aparece onde ainda faz sentido
  (`/landing`, catálogo, contato etc.), sem duplicar — uma rota, um chrome.
- `src/config/routes.ts`: `home: "/"`, `novaHome: "/nova-home"` (legado),
  `account: "/minha-conta"` (novo); `isNovaHomeRoute(pathname)` novo
  (normaliza barra final; vale para home, conta, novaHome e
  novaHomeAccount) com o comentário "um só chrome por rota, em todas as
  entradas (PublicSiteApp, CatalogMvpShell e App)".
- `src/PublicSiteApp.tsx`: `/` e `/landing` (LandingPage), `/nova-home` →
  redirect para `/`, `/minha-conta` (NovaHomeAccount);
  `PublicSiteChrome` esconde o chrome global nas rotas Nova Home via
  `isNovaHomeRoute` (antes era o teste inline `/nova-home*`).
- `src/App.tsx` + `src/components/layouts/MainLayout.tsx`: mesma troca —
  `/` serve NovaHome, `/nova-home` redireciona, `/minha-conta` serve a
  conta; `MainLayout` recebe `hideGlobalChrome` e não renderiza
  `ArcadeNav`/`ArcadeFooter` nas rotas Nova Home.
- `src/CatalogMvpShell.tsx`: no modo não-comercial, `/` vira NovaHome e
  entram as rotas legadas/conta; no modo comercial
  (`VITE_TONECOS_COMMERCIAL_MVP`) nada muda — Home antiga + navegação
  comercial próprias, app comercial intocado. O chrome do shell é
  escondido nas rotas Nova Home via `CatalogMvpNav`/`CatalogMvpFooter`
  internas (usam `useLocation`, retornam null).
- `src/config/catalog-public-mvp.ts`: conjunto PUBLIC passa a incluir
  home, account, novaHome e novaHomeAccount (antes não tinha a conta).
- Links internos atualizados: `NovaHome.tsx` (cards do hub e barra móvel
  apontam `/minha-conta`), `NovaHomeAccount.tsx` (`sectionBase` virou
  `PUBLIC_ROUTES.home`, voltar aponta para `/`), `NovaHomeCoins.tsx`
  (usa `PUBLIC_ROUTES.novaHomeAccount`), `NovaHomeHeader.tsx` (o padrão
  de `sectionBase` é `""`, âncoras funcionam em `/`).
- Caminhos de assets sob `/nova-home/` (`ent-*.jpg`, `hero.webp`,
  `conta-*.webp`) NÃO são rotas — são arquivos em `public/nova-home/` e
  continuam iguais.
- Testes: `PublicSiteApp.test.tsx` (raiz serve a Nova Home sem chrome
  global; `/landing` serve a antiga com chrome; legados redirecionam),
  `NovaHomeHeader.test.tsx`, `NovaHomeAccount.test.tsx` (links para `/` e
  `/#seção`), `routes.test.ts` (bloco novo `isNovaHomeRoute`).

### Verificação (tudo no PC, branch `feat/nova-home-tonart`, HEAD `82602846`)

- Prettier (14 arquivos tocados): exit 0 (5 arquivos precisaram de
  `--write` antes).
- Typecheck (`npm run typecheck`, `tsc -b`): exit 0 (84 s; a primeira
  tentativa morreu no timeout de 60 s do comando, não no tsc).
- ESLint (14 arquivos tocados): exit 0.
- Vitest: 28/28 nos 5 arquivos tocados/relacionados
  (`PublicSiteApp`, `NovaHomeHeader`, `NovaHomeAccount`, `routes`,
  `NovaHome`); 51/51 nos 3 arquivos do shell/catálogo
  (`catalog-public-mvp`, `TonecosCommercialApp.admin-guard`,
  `TonecosCommercialApp.local-preview`). Ruído pré-existente no stderr:
  jsdom sem o pacote `canvas` (`NovaHomeShowcase` desenha retrato em
  canvas) — não é falha.
- Build (`npm run build`): exit 0 (27,5 s; inclui os checks de segurança
  do catálogo e o `assert-public-mvp-bundle`).
- Ao vivo no host dev `http://localhost:8080` (Chrome headless via CDP,
  1440px e 390px): `/` renderiza a Nova Home (PRESS START, header e
  rodapé do concept, sem overflow-X); `/nova-home` termina em `/`
  (redirect confirmado pelo `location.href` final); `/minha-conta`
  renderiza a conta completa (GUARDIÃO 11/12, 164 Coins, 7% por pedido,
  Zoro em produção com o stepper, Akatsuki 4/12, emblemas); o legado
  `/nova-home/minha-conta` termina em `/minha-conta` com o mesmo
  conteúdo; `/landing` segue com a Home antiga e o chrome global.
  Ressalva de medição: o texto renderizado usa caixa alta via CSS
  (`GUARDIÃO`, `ZORO`, `VISÃO GERAL`) — marcadores em caixa mista falham
  na busca; não é defeito da página.
- `vite preview` na porta 4173 (build sem as flags do site público) serve
  OUTRA entrada (app de catálogo, 404 em `/minha-conta`) — o preview só
  vale com as mesmas flags do dev (`VITE_TONART_PUBLIC_SITE_MVP=true`
  etc.). O preview temporário foi parado; o dev 8080 segue no ar.

### Pendências

1. Ligar a conta aos dados reais (hoje só o exemplo fictício marcado).
2. Aplicar o SQL comercial no Supabase (decisão do dono; sem ele, o aviso
   "Fonte temporária" e os erros de console do Supabase seguem por desenho).
3. Retarget da base do PR #232 para `main` após o merge do PR #230, e o
   merge/deploy do #232 — só com ordem do dono.
4. Qual entrada o `npm run build` sem flags deve gerar (site público,
   catálogo ou comercial) — hoje o build padrão não serve a Nova Home no
   `vite preview`; o dev com as flags serve.

## Fase 6 â€” Minha Conta ligada aos dados reais (09/12/2026)

### Achado de investigaÃ§Ã£o (antes de escrever cÃ³digo)

- As fontes reais JÃ existem, todas atrÃ¡s do gate comercial: perfil
  (`tonecos-account-service.ts`, tabela `profiles`, sÃ³ a prÃ³pria conta),
  Coins (`tonecos-coins-service.ts`, RPC `get_my_tonecos_coin_balance` +
  tabela `tonecos_coin_entries`), pedidos/orÃ§amentos
  (`catalog-quote-service.ts`, `loadMyCatalogQuotePage`), peÃ§as recebidas
  (`customer-dashboard-service.ts`, `profiles.pieces_owned`), etapa de
  produÃ§Ã£o (`order-progress-service.ts`, tabela `production_queue`),
  planos/assinaturas (`subscriber-dashboard-service.ts`).
- O gate que bloqueia a entrada pÃºblica: todo serviÃ§o comercial comeÃ§a com
  `assertTonecosCommercialEnabled()` (`tonecos-commercial-authority.ts`),
  que lanÃ§a `tonecos_commercial_mvp_disabled` quando
  `VITE_TONECOS_COMMERCIAL_MVP !== "true"` OU (`PREVIEW_READ_ONLY` E sem
  `LOCAL_SUPABASE_FALLBACK`) OU `VITE_PUBLIC_CATALOG_MVP === "true"`. No
  dev do host 8080 (flags do site pÃºblico) nÃ£o hÃ¡ Supabase real â€” sÃ³ o
  placeholder local â€” entÃ£o o caminho real NUNCA renderiza na entrada
  pÃºblica. Ele sÃ³ renderiza na entrada comercial, onde `/minha-conta`
  NÃƒO estava montada. Quebrar o gate foi descartado; a conta foi montada
  na entrada comercial, no lugar certo.
- NÃƒO existe fonte verificada que mapeie um cliente ao progresso da
  Akatsuki (quais dos 12 personagens ele tem) â€” isso fica "a confirmar".

### O que mudou

- NOVO `src/services/account/tonart-real-account.ts`:
  `loadRealTonecosAccount()` carrega em paralelo perfil, saldo de Coins,
  extrato de Coins (20) e orÃ§amentos (10); peÃ§as recebidas e etapa de
  produÃ§Ã£o sÃ£o fail-soft (null quando nÃ£o hÃ¡ dado/fila). Retorna
  `{status: "real" | "logged-out" | "unavailable" | "error"}` â€” nunca
  rejeita nos estados esperados. Erros classificados pela mensagem:
  `tonecos_commercial_mvp_disabled` â†’ `unavailable`,
  `tonecos_login_required` â†’ `logged-out`, resto â†’ `error`. CPF, endereÃ§o,
  telefone e chave Pix NÃƒO passam por aqui â€” ficam sÃ³ no `/perfil`.
- NOVO `src/services/account/tonart-account-view.ts`: modelo de exibiÃ§Ã£o
  Ãºnico (`AccountView`, `mode: "example" | "real"`). Campos sem fonte real
  sÃ£o `null` e a pÃ¡gina mostra "a confirmar" â€” nunca inventa nÃºmero.
  Akatsuki Ã© sempre null no modo real (sem fonte verificada).
- NOVO `src/hooks/useRealTonecosAccount.ts`: hook React Query no padrÃ£o
  do `useCoinsRules` (stale 5 min, sem retry).
- `src/pages/NovaHomeAccount.tsx`: usa o hook; enquanto carrega, mostra
  o exemplo (sem esqueleto, sem dado pela metade); com `status === "real"`
  renderiza a conta real, senÃ£o o exemplo. Nova prop
  `chrome?: "concept" | "shell"` (padrÃ£o `"concept"`): na entrada
  comercial (`chrome="shell"`) a pÃ¡gina pula `NovaHomeHeader`/`Footer`
  para nÃ£o duplicar o chrome do shell comercial. Banner por estado: real
  â†’ "Sua conta â€” estes sÃ£o os dados da sua conta TONART." + link
  "Ver conta completa â–¸" para `/perfil`; exemplo + sem login â†’ texto do
  exemplo + "Entre na sua conta" (`/login`); exemplo + indisponÃ­vel â†’
  "A conta real nÃ£o estÃ¡ disponÃ­vel neste canal pÃºblico â€” ela vive no
  canal comercial."; exemplo + erro â†’ "NÃ£o foi possÃ­vel carregar sua
  conta real agora." NÃ­vel/cashback com peÃ§as null mostram "A confirmar".
- 5 subcomponentes (`NovaHomeAccountOverview/Orders/Coins/Levels/Data`)
  passam a receber o `AccountView`: pedido pode nÃ£o existir, imagem sÃ³
  quando existe, stepper sÃ³ com etapa, extrato real lista as entradas,
  Data mostra nome/e-mail do dono no modo real e "SÃ³ no perfil completo"
  nas linhas de telefone/endereÃ§o.
- `src/TonecosCommercialApp.tsx`: rota `PUBLIC_ROUTES.account`
  (`/minha-conta`) â†’ `<NovaHomeAccount chrome="shell" />` atrÃ¡s do MESMO
  gate de lanÃ§amento do `/perfil` (`CUSTOMER_ACCOUNTS_VISIBLE`, env
  `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE`; sem a flag, mostra
  `CustomerAccountComingSoon`); `PUBLIC_ROUTES.novaHomeAccount`
  redireciona para `/minha-conta`.
- Testes: NOVO `tonart-real-account.test.ts` (5 testes, serviÃ§os mockados:
  sem login, indisponÃ­vel, sucesso real, dados parciais, erro); novo teste
  em `NovaHomeAccount.test.tsx` (modo real: Cliente Real, 150 Coins,
  pedido naruto, peÃ§as a confirmar, link `/perfil`). CorreÃ§Ã£o de um teste
  defasado PRÃ‰-EXISTENTE no HEAD: `TonecosCommercialApp.admin-guard`
  esperava "Fila de comprovantes de assinatura indisponÃ­vel", mas o commit
  `0863cc9e` mudou o texto para "Fila de comprovantes de pagamento
  indisponÃ­vel" sem atualizar o teste â€” expectativa atualizada para o
  texto novo (o componente nÃ£o foi tocado aqui).

### VerificaÃ§Ã£o (tudo no PC, branch `feat/nova-home-tonart`)

- Prettier (12 arquivos tocados, `--write`): exit 0.
- Typecheck (`npm run typecheck:app`): exit 0.
- ESLint (12 arquivos tocados): exit 0 (lento no PC carregado, ~14 min).
- Vitest: `tonart-real-account.test.ts` 5/5, `NovaHomeAccount.test.tsx`
  8/8, `TonecosCommercialApp.admin-guard.test.tsx` 8/8 â€” 21/21. Ressalva:
  as duas primeiras rodadas falharam por infra, nÃ£o por teste: o pool do
  Vitest estourou o timeout ao subir o worker (`[vitest-pool]: Failed to
  start forks worker`, PC carregado â€” mesmo flake visto no PR #232); na
  terceira rodada tudo passou em segundos. Um teste novo falhou de
  verdade na segunda rodada (`getByText("A confirmar")` com 2 ocorrÃªncias
  no modo real) â€” corrigido no teste para `getAllByText` com 2.
- Build (`npm run build`): exit 0 (5m 38s; chunk `NovaHomeAccount`
  37,19 kB no `dist/`).
- Ao vivo no host dev 8080 (entrada pÃºblica, Chrome headless via CDP,
  1440px e 390px): `/minha-conta` mostra o exemplo (GUARDIÃƒO 11/12,
  164 Coins, ZORO em produÃ§Ã£o, Akatsuki 4/12) + o aviso de indisponÃ­vel
  ("A conta real nÃ£o estÃ¡ disponÃ­vel neste canal pÃºblico"); sem
  overflow-X nos dois tamanhos. Ressalva de mediÃ§Ã£o: o texto renderizado
  usa caixa alta via CSS (`GUARDIÃƒO`, `ZORO`) â€” marcadores em caixa mista
  falham na busca; nÃ£o Ã© defeito da pÃ¡gina.
- Ao vivo no segundo dev 8091 (entrada comercial, flags
  `VITE_TONECOS_COMMERCIAL_MVP=true`, `VITE_PUBLIC_CATALOG_MVP=false`,
  `VITE_PREVIEW_READ_ONLY=false`,
  `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE=true`,
  `VITE_CATALOG_QUOTES_ENABLED=true`, `VITE_TONECOS_COINS_ENABLED=true`;
  servidor parado depois do check, 8080 intacto): `/minha-conta`
  renderiza o CAMINHO REAL com os dados locais de preview (fictÃ­cios,
  sÃ³ em dev â€” NÃƒO Ã© cliente real): "OlÃ¡, Marina Oliveira.", 150 Coins,
  pedido NARUTO (status pending, total R$ 300, entrada R$ 50, restante
  R$ 250), "Etapa a confirmar com o estÃºdio." (sem fila de produÃ§Ã£o),
  nÃ­vel e Akatsuki "a confirmar" (peÃ§as recebidas sem fonte no preview),
  link "Ver conta completa â–¸" para `/perfil`; nav comercial uma sÃ³ vez
  (sem duplicar o header do concept â€” `chrome="shell"` funciona); sem
  overflow-X em 1440px e 390px.
- O caminho real com Supabase de verdade ainda NÃƒO foi verificado ao vivo
  (sÃ³ o preview local em dev) â€” ver pendÃªncias.

### PendÃªncias

1. Aplicar o SQL comercial no Supabase (decisÃ£o do dono; sem ele, o aviso
   "Fonte temporÃ¡ria" segue por desenho no site pÃºblico).
2. Flag de lanÃ§amento `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE`
   para liberar a conta real no ar (hoje o `/minha-conta` comercial mostra
   "em breve" sem ela, por desenho).
3. Verificar o caminho real com Supabase de verdade (login real, saldo,
   pedidos e produÃ§Ã£o de um cliente real) â€” o check desta fase usou sÃ³ o
   preview local de dev.
4. Fonte verificada do progresso da Akatsuki por cliente (hoje "a
   confirmar" no modo real).
5. Retarget da base do PR #232 para `main` apÃ³s o merge do PR #230, e o
   merge/deploy do #232 â€” sÃ³ com ordem do dono.


## Fase 7 — Fonte da Akatsuki por cliente + SQL comercial preparado (09/12/2026)

Escopo: só investigação (leitura) + documentação. Nenhum código mudou,
nenhuma página mudou, nada aplicado no Supabase.

### Akatsuki por cliente: sem fonte completa — segue "a confirmar"

Veredito: NÃO existe hoje uma fonte completa e verificável para quantas
peças da Akatsuki (12, escala 1/10) cada cliente tem. Por isso a Minha
Conta real continua com `akatsukiOwned: null` ("a confirmar") e nenhum
número foi inventado. O que existe, o que falta e o que seria preciso:

O que existe (código + schema, sem prova ao vivo no banco de produção):

- Assinaturas/planos: `listMyTonartPlanHistory` (só a própria conta)
  lê `subscriptions` + `subscription_deliveries` e devolve, por plano:
  `collectionName`, `collectionId`, `selectedModelSlugs`,
  `collectionModelSlugs` e as entregas com `status` (enum
  `purchase_status`: `pending | confirmed | in_production | shipped |
  `delivered | cancelled | deposit_paid | awaiting_balance`) e
  `modelSlug`. Dá para contar peças ENTREGUES de um plano — mas só do
  plano, ver abaixo.
- Schema de coleção: `collections` (`id, name, slug, ...`),
  `collection_characters` (`collection_id, name, release_order,
  release_month, status, source_model_id`) e
  `subscription_deliveries.collection_character_id` /
  `standalone_purchases.collection_character_id`
  (`20260309154640_add_collection_character_id_to_purchases.sql`).
- `user_characters` (`user_id, character_id, acquired_at,
  acquisition_type, price_paid`) existe no schema, mas NENHUM serviço
  de cliente a lê (só referências de tipo/admin) — não é fonte ligada.

O que falta (por isso não foi ligado):

1. Avulso sem leitura para o cliente: `standalone_purchases` só é lido
   por serviços de admin. Quem comprou Akatsuki avulsa (R$ 300/peça)
   não aparece em nenhuma fonte "minha" — contar só as entregas do
   plano subcontaria esses clientes, apresentando um total errado.
2. Sem identificador estável da Akatsuki: nenhuma migration tem seed
   nem a string "Akatsuki"; a coleção só existe se criada no admin
   (nome/slug definidos lá). `listMyTonartPlanHistory` devolve
   `collectionName`, não o slug — identificar por nome é frágil.
3. Sem as 12 identidades: nomes/slugs dos 12 personagens não constam
   no repo nem no briefing. A grade da conta marca por índice
   ("Peça 1..12"), não por personagem — mesmo com a contagem, não dá
   para marcar QUAIS peças o cliente tem.
4. Sem prova ao vivo no banco de produção: a linha da coleção Akatsuki
   e eventuais entregas nunca foram verificadas no Supabase real
   (só o preview local de dev, que não tem esses dados).

Para resolver (trabalho futuro, decisão do dono): um serviço/RPC de
cliente `listMyCollectionProgress(collectionSlug)` que some, só das
próprias linhas, os `collection_character_id` distintos com
`status = 'delivered'` em `subscription_deliveries` E em
`standalone_purchases`, com a coleção Akatsuki confirmada no admin
(slug fixo) e os 12 personagens cadastrados em `collection_characters`.
Só então `loadRealTonecosAccount` pode preencher `akatsukiOwned` e a
grade pode marcar as peças certas — com falha fechada para `null`
("a confirmar") quando a fonte falhar, como já fazem `piecesOwned` e
a etapa de produção.

### SQL comercial: conferido e pronto para o dono aplicar

- `docs/TONART-COMMERCIAL-SETTINGS.sql`: as 10 chaves conferidas uma a
  uma contra a SSOT (entrada R$ 50/100/200; cashback 5%/7%/12 peças
  8%; teto 40%; bônus do plano 10 Coins/peça) e contra o código — todas
  as 10 são lidas por `coins-rules-service.ts`,
  `pricing-settings-service.ts`, `novaHomePricing.ts` ou
  `AdminSystemSettings.tsx`.
- Schema conferido: `system_settings (key TEXT PRIMARY KEY, value TEXT
  NOT NULL)` (`20260309143736_create_core_tables.sql`) — o
  `insert ... on conflict (key) do update` funciona como está; o aviso
  do cabeçalho do `.sql` ("ajuste os nomes de tabela/coluna") está
  desatualizado e não precisa ser seguido.
- Passo a passo para o dono: `docs/TONART-COMMERCIAL-SETTINGS-APLICAR.md`
  (SQL Editor, conferência antes/depois, alternativa via
  Admin > Configurações, e como desfazer). NADA foi aplicado no banco.

## Fase 8 — Progresso da Akatsuki por cliente (09/12/2026)

### O que mudou

- Novo serviço de cliente `src/services/collections/collection-progress-service.ts`:
  `listMyCollectionProgress(collectionSlug)` resolve a coleção pelo slug fixo
  `akatsuki` (`collections.slug`, só `is_active = true` e `status = 'active'`),
  lê os personagens em `collection_characters` (o total vem daqui, não de
  `total_characters`) e soma os `collection_character_id` distintos com
  `status = 'delivered'` em `subscription_deliveries` (plano) e em
  `standalone_purchases` (avulso), sem duplicar quem tem a mesma peça nas
  duas fontes. Retorna `{ collectionId, collectionSlug, collectionName,
  total, owned, ownedCharacterIds }`; coleção ausente ou sem personagens
  devolve `null`; qualquer erro de leitura rejeita (falha fechada).
- `tonart-real-account.ts`: `RealTonecosAccount` ganhou `akatsukiOwned` e
  `akatsukiTotal` (número ou `null`), carregados por `loadAkatsukiProgress`
  junto com o resto da conta; se o serviço falhar, vira `null` sem derrubar
  a conta. `tonart-account-view.ts` passa os dois campos para a view (total
  com fallback 12); `NovaHomeAccount.tsx`, `NovaHomeAccountOverview.tsx` e
  `NovaHomeAccountLevels.tsx` seguem mostrando "a confirmar" quando
  `akatsukiOwned === null`.
- Novo teste `collection-progress-service.test.ts` (7 testes) e ajustes em
  `tonart-real-account.test.ts` (progresso 5/12 e caso de falha → `null`).
- Nova migration/seed (arquivo, NÃO aplicada):
  `supabase/migrations/20261209120000_tonart_akatsuki_collection_seed.sql`
  cria só a linha da coleção (`Akatsuki`, slug `akatsuki`, ativa,
  `total_characters = 12`), `on conflict (slug) do nothing`. Os 12
  personagens NÃO são criados aqui — os nomes são curadoria da Tonecos e
  não constam da SSOT; precisam ser cadastrados no admin com
  `is_catalog = true`.

### Verificação (tudo no PC, branch `feat/nova-home-tonart`, HEAD `145347c9`)

- Prettier `--check` nos arquivos tocados: só os 2 novos precisaram de
  `--write`; os demais já estavam no padrão.
- Typecheck `npm run typecheck:app`: exit 0 (271,9s).
- ESLint nos 8 arquivos tocados: exit 0 (447s).
- Vitest: NÃO rodou nesta fase — 4 tentativas, 2 pools (`forks` e
  `threads`), todas com `[vitest-pool]: Failed to start forks worker...
  Timeout waiting for worker to respond`, 0 testes executados. É o flake
  de infra conhecido do PC carregado; nas fases anteriores passou na 3ª
  tentativa.
- Fallback (esbuild + node, fora do Vitest, com o cliente Supabase
  stubado): harness do serviço — 8/8 cenários PASS (soma plano+avulso sem
  duplicar, zero entregas → `owned` 0, coleção ausente → `null`, coleção
  sem personagens → `null`, slug inválido, usuário diferente e erro de
  leitura rejeitam); harness da ligação — 9/9 PASS (`akatsukiOwned` 5 /
  `akatsukiTotal` 12 chegam à conta real; falha → `null` sem derrubar o
  resto).
- Build `npm run build`: exit 0, `✓ built in 11m 47s`.
- Ao vivo no host 8080: `/minha-conta` HTTP 200 — a página pública segue
  mostrando o exemplo (sem regressão; a conta real só aparece no canal
  comercial com a flag ligada).
- `LandingPage.tsx` intacto (diff 0). Nada aplicado no Supabase.

### Pendências (atualizado)

1. Aplicar o SQL comercial no Supabase — passo a passo pronto em
   `docs/TONART-COMMERCIAL-SETTINGS-APLICAR.md` (decisão do dono).
2. Flag `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE` para liberar
   a conta real no ar.
3. Verificar o caminho real com Supabase de verdade (login real).
4. Fonte da Akatsuki por cliente — serviço implementado nesta fase
   (`listMyCollectionProgress`); depende só da coleção no admin: criar a
   coleção `akatsuki` (seed pronto, arquivo, não aplicado) + os 12
   personagens em `collection_characters` com `is_catalog = true` +
   entregas com `collection_character_id` e `status = 'delivered'`
   (decisão do dono).
5. Retarget da base do PR #232 para `main` após o merge do PR #230, e
   o merge/deploy do #232 — só com ordem do dono.
