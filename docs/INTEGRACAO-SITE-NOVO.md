# Site novo: o que falta ligar

Guia para quem cuida da integração. A estrutura e o visual estão prontos; a
branch é `lancamento/site-novo`. Regras do repositório: `AGENTS.md`.

## Onde fica cada coisa

| Assunto                         | Lugar único                                          |
| ------------------------------- | ---------------------------------------------------- |
| Endereços                       | `src/config/routes.ts` e `src/config/rank-routes.ts` |
| Visual (cores, letras, espaços) | `src/components/home-rank/*.css`, escopo `.hr`       |
| Escalas e pedido por altura     | `src/components/home-rank/piece-size.ts`             |
| Universos do catálogo           | `src/hooks/useCatalogUniverses.ts`                   |
| Coleções e calendário           | `src/services/collections/`                          |
| Termos e privacidade            | `src/config/legal-content.ts`                        |
| O que está aberto ao público    | `src/config/tonart-launch-visibility.ts`             |

## Falta ligar ou conferir

1. Cadastro, confirmação por e-mail, login e recuperação de senha com conta
   real. O endereço do site e o da prévia precisam estar liberados nos
   redirecionamentos do Supabase Auth.
2. Pedido completo: orçamento, valor, entrada no Pix, comprovante, etapas,
   restante e entrega, vistos pelo cliente e pelo painel.
3. Avisos por e-mail ao cliente e à equipe.
4. Migrations: `20261223120000` (taxas do cartão) e `20261225090000`
   (clientes do painel) estão aplicadas, conferido em 24/12/2026.
   `20261220090000` (mácrons na busca) e `20261221210000` (catálogo por
   personagem) não constam no histórico do banco: conferir se foram aplicadas
   por outro caminho antes de rodar.
5. `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE=true` em produção, só com
   aprovação do dono. Na prévia da Vercel as contas já abrem sozinhas
   (`vite.config.ts`).
6. Ferramentas do painel (`/painel/ferramentas`): conferir com conta de
   administrador. Escolher fotos para a Black Friday ficou sem botão no
   catálogo novo; o serviço pronto é `addPromotionImage`.

### Achados do teste real de 24/12/2026 (prévia, contas reais)

- Funcionou: cadastro, login, pedido por altura, conta do cliente, resposta com
  valor no painel e todas as telas do painel.
- O endereço estável da prévia foi liberado em `ALLOWED_ORIGINS` e nos
  redirecionamentos do Auth. Testado na prévia com contas reais, em 24 e
  25/12/2026: pedido integral e pedido com entrada, do orçamento à entrega
  (comprovante enviado, recusado, reenviado e aprovado, restante, rastreio,
  estante e crédito de Coins). Os dois pedidos TESTE e
  tudo que veio deles foram apagados em 25/12/2026, com ok do dono. A Akatsuki tem
  11 modelos da Samiho Studios (espaço 12 vazio, um por
  mês de abril/2027 a março/2028) e está em "Em
  breve": com personagens, "Aberta" passa a aceitar pedidos. Antes de abrir:
  licença de venda do estúdio, 12º personagem ou 11 peças (nesse caso
  definir o preço da coleção completa) e fotos próprias. A assinatura foi
  testada do pedido à entrega em 25/12/2026 (mensal e pagamento único) e os
  dados de teste foram apagados. A migration
  `20261225200000_tonart_collection_alerts.sql` já está aplicada: e-mail de
  assinatura nova para a equipe e de abertura para quem pediu aviso. As peças assinadas aparecem só
  em Coleções; `subscriber-dashboard-service` (e o teste) saiu do repositório.
  Ao lançar, tirar a prévia das duas listas.
- `tonartstudio.com.br` usa o DNS do Registro.br. Os registros de envio do
  Resend estão em `send` e `resend._domainkey`. O domínio principal não tem MX:
  `contato@tonartstudio.com.br` envia, mas ainda não recebe.
- Worker do catálogo na Cloudflare: `/api/admin/telegram-drafts/*` responde
  `admin_required` a um administrador válido (conferir `ADMIN_SUPABASE_URL` e
  `ADMIN_SUPABASE_ANON_KEY`, que devem ser do projeto em uso), e
  `/api/admin/promotions/blackfriday` responde 404 (publicar a versão atual e a
  migration `0054`).
- E-mails da conta (25/12/2026): SMTP do Resend ligado no Supabase Auth, na
  conta tonecosstudio do Resend, com remetente `TONART Studio` e
  `contato@tonartstudio.com.br`. Modelos de confirmação e de nova senha
  aplicados a partir de `supabase/templates/`; mudou o arquivo, reaplicar no
  painel. Nova senha testada: entregue. Limite inicial de 30 e-mails por hora.
  Os outros avisos do Auth continuam no modelo padrão.
- Comprovante de pedido (25/12/2026): o envio era recusado pelo cofre
  `payment-vouchers`, porque `20261114155000` recriou as regras só com
  assinaturas. Corrigido em `20261225160000_tonart_order_voucher_storage.sql`,
  aplicada. Testado: cliente envia, equipe abre, recusa e o cliente é avisado.
- Avisos de pedido por e-mail (25/12/2026): `20261225120000_tonart_order_emails.sql`
  aplicada, função `tonart-order-emails` publicada e segredos `EMAIL_API_KEY`,
  `EMAIL_FROM` e `EMAIL_FROM_NAME` gravados. "Verify JWT" desligado só nessa
  função, com o ok do dono, como diz o `supabase/config.toml`. Testado pelo
  painel: "a caminho" e "entregue" chegaram sozinhos. Todos os avisos
  de pedido avulso foram vistos na prática; os de coleção, ainda não.
  Os textos nascem na migration, junto com o aviso do
  sininho; o desenho fica em `supabase/functions/_shared/order-email-template.ts`.
  Os botões usam `SITE_URL`: antes do lançamento, abrem o site antigo.
- E-mails com os dados do pedido (02/01/2027): `20270102150000_tonart_email_details.sql`.
  `claim_order_emails` devolve `details`, montado na hora do envio a partir do id no
  endereço do botão: foto da peça, parcelas, valores e, só para a equipe, o contato
  do cliente. Sem id no endereço, o e-mail sai só com o texto. Resposta ao e-mail da
  equipe vai para o cliente; a do cliente, para `tonecosstudio@gmail.com`.
- O projeto está no plano gratuito, com o período de tolerância encerrado: se
  passar da cota, o banco para de responder (402). Em 24/12/2026 o maior uso
  era o tamanho do banco, 247 MB de 500 MB.
- Reserva com entrada: em produção só aparece no pedido com
  `VITE_TONART_PREORDER_ENTRY_PUBLICLY_VISIBLE=true`. Sem ela, a loja explica a
  entrada, mas todo pedido nasce com pagamento integral.

## Cuidados

- Cópia diária (dono, 01/01/2027: a loja fica no plano grátis por enquanto): o banco chama
  `/copia-diaria` às 3h40 com um código de uso único, e `cloudflare/daily-backup.mjs`
  guarda o `.json.gz` no cofre R2 `tonart-copias` (ligação `BACKUPS`, só em
  produção). Ficam 30 dias e o dia 1 de cada mês. Fotos e comprovantes não vão.
  Registro em `private_api.backup_runs`; 50 horas sem cópia geram e-mail.
- O nome público é sempre TONART Studio, nunca só "Tonart" (dono, 01/01/2027: já existe
  outro site chamado Tonart). Exceção: TONART Coins, nome do programa.
- Tonart é a marca da loja e uma empresa nova; a Tonecos é quem fabrica (dono,
  01/01/2027). O nome do fabricante vem de `MAKER_NAME` (`src/config/brand.ts`).
  Entregas, comentários e compras antigas são da Tonecos: diga isso no texto.
- Toda chamada ao Supabase tem limite de tempo (`src/integrations/supabase/timed-fetch.ts`):
  20 s, 60 s para funções e 120 s para arquivos. Não crie outro cliente sem ele.
- Prazo de produção (45 dias úteis, decisão do dono de 31/12/2026) fica só em
  `src/config/production-time.ts`. A cidade mostrada no site (Salvador, Bahia)
  fica em `CONTACT.CITY`. O pedido por altura não tem mínimo comercial: aceita de
  1 a 120 cm, e o orçamento diz o que dá para fazer.
- O painel antigo saiu. Todo endereço `/admin/...` leva à página equivalente
  em `/painel` (`src/config/rank-routes.ts`).
- O banco aceita só as escalas conhecidas. Pedido por altura vai como `outro`,
  com a altura na primeira linha das observações. Use `quoteSize` e `sizeText`;
  não monte nem leia esse texto em outro lugar.
- A prévia da Vercel grava no banco real da loja. Use "TESTE" no nome.
- Sem conta conectada, `npm run dev` mostra dados de exemplo em conta e painel.
- A peça é "impressa", nunca "modelada", e o site não fala em "3D".
- Mudou o texto dos termos? Primeiro uma migration que aceite a versão nova
  (modelo: `20261225220000_tonart_terms_version_2026_12_25.sql`, já aplicada),
  depois a data em `legal-document-versions.ts`. Na ordem inversa o banco
  recusa todo cadastro. A versão `2026-11-29` segue aceita por causa do site
  antigo; tirar depois do lançamento.
- Antes de lançar, apagar as contas de teste: "teste" e a criada em 25/12/2026.
- Tudo roda em plano grátis, por decisão do dono. Em 25/12/2026: banco com 248
  de 500 MB e tráfego com 0,32 de 5 GB no mês. Não abra leitura repetida que
  traga listas inteiras, nem guarde imagem no Supabase. O e-mail de aviso a partir de
  400 MB já está ligado (`20261225234000_tonart_database_guard.sql`). O plano grátis não faz cópia de segurança. A Vercel não permite uso
  comercial no plano Hobby: por isso a
  loja vai para a Cloudflare (plano grátis aceita loja; só proíbe digitar
  cartão no site).
- Cloudflare: usa o projeto Pages `tonecosstudio`, que já existe, já está
  ligado ao GitHub e já tem o acesso ao catálogo (`CATALOG_WORKER`).
  `cloudflare/site-worker.mjs` junta as mesmas peças da Vercel, com as opções
  públicas em `cloudflare/store-env.mjs`. Lá o comando é `npm run build:pages`,
  e só `lancamento/site-novo` gera versão de teste. Falta, com ok do dono:
  apontar o domínio, levando junto os registros de e-mail do Resend. Depois da troca, sai o que é só da Vercel.
- Endereço de teste na Cloudflare (25/12/2026):
  `https://lancamento-site-novo.tonecosstudio.pages.dev`, montado a cada envio
  para `lancamento/site-novo` e protegido pelo Cloudflare Access (código por
  e-mail). Está liberado nos redirecionamentos do Auth e em `ALLOWED_ORIGINS`,
  junto com o domínio da loja e a prévia da Vercel. Ao lançar, tirar os dois
  endereços de teste das duas listas.
- Testado nesse endereço em 25/12/2026: páginas públicas, fotos, conta do
  cliente, as 10 telas do painel e um pedido TESTE do orçamento à entrega
  (entrada, comprovante, restante, rastreio e estante). Tudo apagado depois.
- `20261225235500_tonart_catalog_recent_fast.sql` aplicada em 25/12/2026, com ok
  do dono: "Chegaram ao catálogo" devolve a mesma lista sem ler a tabela inteira.
- Versão oficial na Cloudflare: sai de `main`, com `STORE_RELEASE`
  (`cloudflare/store-env.mjs`) liberando Google e mapa do site só quando
  `STORE_LAUNCHED` for `true` (desde 26/12/2026 está `false`, até o lançamento). `www` leva ao
  endereço principal e a cópia em `pages.dev` fica fora do Google. A Vercel
  segue montando a mesma loja, como reserva.
- Troca do DNS: o domínio usa DNSSEC no Registro.br. Tirar o registro DS e
  esperar mais de uma hora antes de trocar os servidores, senão o site cai.
  Registros a levar: `send` (MX e SPF), `resend._domainkey` e `catalogo` (Vercel).
- No ar pela Cloudflare desde 25/12/2026: servidores `kallie` e
  `yevgen.ns.cloudflare.com`, domínio e `www` ligados ao projeto Pages, HTTPS
  obrigatório e medidor de visitas da Cloudflare desligado. Endereços de teste
  retirados do Auth e de `ALLOWED_ORIGINS`; contas de teste apagadas.
- `20261226013000_tonart_catalog_grouped_fast.sql`: vitrine de `/modelos` com
  índice por personagem, mesma resposta. Aplicada em 25/12/2026 (de 2,8 s para
  cerca de 0,5 s).
- `20261226014500_tonart_catalog_search_order.sql`: na busca, o personagem
  procurado vem primeiro. Aplicada em 25/12/2026. A busca rápida do menu usa a
  mesma lista agrupada.

## Pagamento pelo site com a Stripe (25/12/2026)

O cliente paga entrada, restante ou valor integral no próprio pedido, com cartão
à vista (ele paga a taxa) ou Pix, quando a conta da Stripe tiver Pix liberado. A
chave Pix da Tonart com comprovante continua valendo como segunda opção.

- **Banco:** `20261226030000_tonart_online_payments.sql`. O valor sai do pedido
  (`quote_amount_due`) e a taxa sai de `card_installment_rates`. O registro usa a
  mesma regra do registro manual (`record_quote_payment`).
- **Função:** `tonart-payments` (`verify_jwt = false`, porque a Stripe chama sem
  login). O aviso da Stripe não é aceito como prova: a função consulta a sessão
  na Stripe antes de registrar.
- **Segredo:** `STRIPE_SECRET_KEY`, só em Supabase, Edge Functions, Secrets. A
  chave define se é teste ou real. O endereço de aviso é criado ao ligar.
- **Painel:** Regras, Pagamento pelo site. Em teste, só a equipe vê os botões.
  Chave real pede uma segunda confirmação.
- **Pagamento que não bate** (pedido mudou ou já estava pago): fica como
  `attention`, aparece no pedido e avisa a equipe por e-mail. Nada é devolvido
  sozinho.
- **Devoluções e contestações (01/01/2027):** `20270101220000_tonart_refunds.sql`.
  A devolução é feita na Stripe e a loja registra sozinha em
  `private_api.order_refunds`; fora da Stripe, a equipe registra no pedido.
  Devolver tudo encerra o pedido (menos se a peça já foi enviada) e devolve os
  Coins. Ao mudar `EVENTS` na função, publicar e clicar em Conferir a conta de
  novo: é isso que atualiza os avisos na Stripe e busca o que ficou para trás.
- **Coleções (01/01/2027):** `20270101233000_tonart_collection_billing.sql` e
  `collections.ts` na função. A equipe confirma o pedido com o frete e o cliente
  paga na conta: cartão mensal, Pix Automático ou de uma vez. O banco conta as
  parcelas; a função pede `cancel_at_period_end` na última. Não use `cancel_at`
  com data: a Stripe cobra a última parcela pela metade. Cancelar é na conta do
  cliente ou no painel, em Coleções, no mês.
- **Limites:** a Stripe não parcela no Brasil.

## Minha conta, topo e rodapé (01/01/2027)

- **Início** responde primeiro "o que depende de mim": orçamento pronto, coleção
  a pagar ou com parcela recusada, endereço faltando. Depois vêm pedidos,
  coleções, card e estante. Extrato e evolução ficam só em Coins e Rank.
- **Celular:** Início, Pedidos e Coleções sempre à vista; o resto abre em "Mais".
- **Pagar um pedido:** com a Stripe ligada, o Pix com comprovante fica recolhido.
- **Topo e rodapé** são os mesmos em todas as páginas, com a atual sublinhada.
- **Título, descrição e foto** do HTML são trocados pelos da página ao abrir
  (`src/lib/page-head.ts`). `robots` não entra na troca.

## Coins só na assinatura (02/01/2027)

Decisão do dono: Coins são só o bônus de quem assina coleção. Com
`coins_cashback_*_percent` em 0, a loja, a conta e o painel deixam de falar de
cashback e desconto (`coinsOnSingleOrders`). Subir os percentuais em Regras traz
tudo de volta; antes, atualizar o item de Coins dos Termos. O uso do saldo ainda
não existe para assinatura. Coleção paga de uma vez tem 5% de desconto.

Vantagens dos ranks, do dono em 02/01/2027: voto nas coleções (C) e desconto em
extras (A), sem frete grátis. O brinde saiu do rank S: vale ao receber 21 peças ou
completar uma coleção, e a equipe coloca na caixa à mão.

## Catálogo organizado (26/12/2026)

Cinco migrações, nesta ordem:

1. `20261226050000_tonart_catalog_adult_hidden.sql` tira do site as 1.230 peças
   marcadas como conteúdo adulto. Elas ficam em Painel, Catálogo, Ocultos, com
   o motivo gravado, e podem voltar de lá.
2. `20261226060000_tonart_catalog_organized.sql` arruma nomes, séries e
   categorias e cria a leitura nova da loja.
3. `20261226070000_tonart_catalog_grouped_page_gone.sql` apaga a leitura antiga.
   Só depois de a versão nova do site estar no ar.
4. `20261226080000_tonart_catalog_last_names.sql` corrige os últimos nomes
   técnicos e junta personagens que apareciam com e sem o sobrenome.
5. `20261226090000_tonart_catalog_store_window.sql` oculta 53 versões sensuais
   de personagens adolescentes ou crianças e uma peça nua sem marca, escolhe as
   capas dos universos e mostra no painel o motivo de cada peça oculta.

O que vale agora:

- Cada peça tem `character_name` (o personagem da ficha) e `piece_type`:
  estatueta, busto, diorama, chibi ou objeto. Chibi, miniatura e acessório
  deixaram de ser categoria e viraram formato.
- Cada série fica em uma categoria só. São 12 categorias.
- As regras rodam no gatilho da tabela, então peça nova já entra arrumada. As
  exceções escritas à mão ficam em `private_api`: `public_catalog_name_fixes`,
  `public_catalog_character_aliases`, `public_catalog_series` e
  `public_catalog_category_names`.
- Depois de uma carga, `public_catalog_rebuild()` refaz séries, contagens e
  capas. O script de carga já chama.
- A loja, a busca e o mapa do site leem tudo por `public_catalog_browse`:
  categoria, série, formato, busca e ordem em uma chamada, um card por
  personagem.
- Os valores de antes estão em `private_api.public_catalog_before_organizing`.

## Estúdios e categorias na loja

- O estúdio de cada peça fica só em `private_api.catalog_studios` e `private_api.catalog_piece_sources`. A loja nunca recebe o nome.
- Painel, Catálogo, "Estúdios e categorias": lugar na loja (primeiro, normal, por último, fora), tipo (estátuas ou miniaturas de 32 mm) e categorias na loja.
- Depois de publicar peças novas, use "Procurar peças novas" para ligá-las ao estúdio e tirar o nome da versão da legenda.
- O que sai da loja vai para "Ocultos" com o motivo e volta sozinho quando a escolha muda.
