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
4. Migration `20261223120000` (taxas do cartão): confirmar se foi aplicada.
   Sem as taxas, o site mostra só o preço no Pix.
   Migration `20261225090000` (clientes do painel: Coins, rank, cidade,
   anotações e extrato completo): aplicar. Sem ela o painel funciona, com
   menos dados e um aviso na tela.
5. `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE=true` em produção, só com
   aprovação do dono. Na prévia da Vercel as contas já abrem sozinhas
   (`vite.config.ts`).
6. Ferramentas do painel (`/painel/ferramentas`): conferir com conta de
   administrador. Escolher fotos para a Black Friday ficou sem botão no
   catálogo novo; o serviço pronto é `addPromotionImage`.

### Achados do teste real de 24/12/2026 (prévia, contas reais)

- Funcionou: cadastro, login, pedido por altura, conta do cliente, resposta com
  valor no painel e todas as telas do painel.
- `admin-rpc` recusa a origem da prévia. Por isso cobrar, confirmar pagamento e
  ofertas não rodam nela. Liberar o endereço da prévia em `ALLOWED_ORIGINS`
  (segredo das Edge Functions) ou testar no domínio oficial.
- Worker do catálogo na Cloudflare: `/api/admin/telegram-drafts/*` responde
  `admin_required` a um administrador válido (conferir `ADMIN_SUPABASE_URL` e
  `ADMIN_SUPABASE_ANON_KEY`, que devem ser do projeto em uso), e
  `/api/admin/promotions/blackfriday` responde 404 (publicar a versão atual e a
  migration `0054`).
- E-mails de cadastro saem no modelo padrão do Supabase. Aplicar
  `supabase/templates/*.html` no painel e ligar SMTP com o domínio da loja.
- Reserva com entrada: em produção só aparece no pedido com
  `VITE_TONART_PREORDER_ENTRY_PUBLICLY_VISIBLE=true`. Sem ela, a loja explica a
  entrada, mas todo pedido nasce com pagamento integral.

## Cuidados

- O painel antigo saiu. Todo endereço `/admin/...` leva à página equivalente
  em `/painel` (`src/config/rank-routes.ts`).
- O banco aceita só as escalas conhecidas. Pedido por altura vai como `outro`,
  com a altura na primeira linha das observações. Use `quoteSize` e `sizeText`;
  não monte nem leia esse texto em outro lugar.
- A prévia da Vercel grava no banco real da loja. Use "TESTE" no nome.
- Sem conta conectada, `npm run dev` mostra dados de exemplo em conta e painel.
- A peça é "impressa", nunca "modelada", e o site não fala em "3D".
