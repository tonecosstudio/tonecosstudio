# TONART Coins: regras, ativação e Termos

Regras preparadas em 22/12/2026. Valem para o cliente só depois da ativação abaixo.

| Regra | Onde vive |
| --- | --- |
| 1 Coin = R$ 1, até 40% do total do pedido | `coins_usage_cap_percent`, conferido por `apply_tonecos_coins_to_quote` |
| A entrada é em dinheiro; Coins entram no restante | mesma função |
| Sempre sobra valor em dinheiro para o pagamento final | mesma função |
| Não abate assinatura de coleção | não existe função para isso |
| Compra direta: mesmo teto, sem abater frete | `submit_tonart_extra_order_for_current_user` |
| Cashback de 5%, 7% ou 8%, com a peça entregue, só sobre o que foi pago em dinheiro | `admin_grant_order_cashback` |
| Cashback e bônus vencem em 12 meses; os mais antigos saem primeiro | `expires_at` em `tonecos_coin_entries` |
| Pedido encerrado sem quitação devolve os Coins, com a validade que tinham | trigger `refund_coins_on_archive` |

Crédito manual do painel continua sem prazo. O orçamento comum não separa o frete: o teto de 40% é sobre o total respondido.

## Ativação

1. Feito em 22/12/2026: `supabase/migrations/20261223090000_tonart_coins_on_quotes.sql` aplicada.
2. Feito: as chaves de `docs/TONART-COMMERCIAL-SETTINGS.sql` já estavam gravadas.
3. Publicar o site com as telas novas.
4. Revisar e publicar os Termos (texto abaixo). A versão dos documentos legais é conferida pelo banco no cadastro: `src/config` e as migrations 20261129232225 e 20261129232440 precisam mudar juntas.
5. Ligar “Clientes podem usar Coins no restante dos pedidos” em `/home-rank/admin/regras` (`coins_quotes_enabled`). Desligar para novos usos é no mesmo lugar; Coins já aplicados continuam valendo.

## Proposta de texto para os Termos, item TONART Coins

Precisa de revisão jurídica. Não foi aplicada em `src/config/legal-content.ts`.

> Coins são créditos virtuais da conta, sem saque, transferência ou conversão em dinheiro. Cada Coin equivale a R$ 1,00 de desconto. Você pode usar Coins para abater parte do restante de um pedido, até o limite percentual informado no próprio pedido. Coins não abatem a entrada, o frete cobrado à parte nem assinaturas de coleção. O cashback é creditado depois da entrega e calculado sobre o valor pago em dinheiro. Cashback e bônus valem por 12 meses a partir do crédito, e os mais antigos são usados primeiro. Se um pedido com Coins for encerrado antes da quitação, os Coins voltam para a conta com a validade que tinham. Mudanças nestas regras não afetam pedidos em que os Coins já foram aplicados.
