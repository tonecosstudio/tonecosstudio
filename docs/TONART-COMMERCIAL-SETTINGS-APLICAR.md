# Aplicar os valores comerciais no Supabase — passo a passo (dono)

> Arquivo com os valores: `docs/TONART-COMMERCIAL-SETTINGS.sql`
> (preparado, NÃO aplicado por nenhum agente).
> Este passo a passo só vale depois que o dono decidir aplicar.

## O que vai mudar

10 chaves na tabela `system_settings` (projeto Supabase da TONART).
Sem elas, o site usa o fallback local e mostra o aviso "Fonte temporária".
Com elas, o site passa a ler os valores oficiais do banco.

| Chave                              | Valor  | O que é (SSOT 06/12/2026)                  |
| ---------------------------------- | ------ | ------------------------------------------ |
| `deposit_tier_1_max_price`         | `500`  | Entrada: até R$ 500                        |
| `deposit_tier_1_amount`            | `50`   | Entrada de R$ 50 até R$ 500                |
| `deposit_tier_2_max_price`         | `1500` | Entrada: R$ 501 a R$ 1.500                 |
| `deposit_tier_2_amount`            | `100`  | Entrada de R$ 100 de R$ 501 a R$ 1.500     |
| `deposit_tier_3_amount`            | `200`  | Entrada de R$ 200 acima de R$ 1.500        |
| `coins_cashback_base_percent`      | `5`    | Cashback 5% (base)                         |
| `coins_cashback_collector_percent` | `7`    | Cashback 7% a partir de 3 peças            |
| `coins_cashback_legend_percent`    | `8`    | Cashback 8% a partir de 12 peças           |
| `coins_usage_cap_percent`          | `40`   | Teto de uso de Coins: 40% do valor da peça |
| `coins_plan_bonus_per_piece`       | `10`   | Bônus do plano: 10 Coins por peça          |

Conferência feita em 09/12/2026: as 10 chaves são as mesmas que o código lê
(`coins-rules-service.ts`, `pricing-settings-service.ts`,
`novaHomePricing.ts`, `AdminSystemSettings.tsx`) e a tabela existe com
`key TEXT PRIMARY KEY, value TEXT NOT NULL`
(`supabase/migrations/20260309143736_create_core_tables.sql`).
O aviso no cabeçalho do `.sql` ("ajuste os nomes de tabela/coluna") está
desatualizado — o schema confere, não precisa ajustar nada.

## Antes de aplicar

1. Confirmar que está no projeto Supabase certo (o da TONART, não outro).
2. Guardar os valores atuais, para poder voltar atrás. No SQL Editor, rodar:
   ```sql
   select key, value from system_settings
   where key like 'deposit_tier%' or key like 'coins_%'
   order by key;
   ```
   Se não voltar nenhuma linha, é porque as chaves ainda não existem —
   normal, é o estado atual (fallback local em uso).

## Aplicar (opção A — SQL Editor, recomendado — usar sempre)

1. No Supabase, abrir **SQL Editor → New query**.
2. Abrir o arquivo `docs/TONART-COMMERCIAL-SETTINGS.sql` no repo e copiar
   o conteúdo inteiro.
3. Colar na query e clicar em **Run**.
4. Resultado esperado: sucesso, sem erro. O comando é um `insert ...
on conflict (key) do update`, então pode rodar de novo sem duplicar:
   se a chave já existir, só atualiza o valor.

## Aplicar (opção B — sem SQL) — NÃO recomendado

Em **Admin > Configurações** no site, dá pra preencher os mesmos 10
campos (entrada escalonada + seção TONART Coins) e salvar um por um.

⚠️ **Não use esta opção pras chaves `deposit_tier_*`.** Este guia foi
escrito antes da migration da entrada escalonada
(`supabase/migrations/20261214143000_tonart_preorder_tiered_deposit.sql`).
Com ela aplicada, as RPCs de pré-venda leem as 5 chaves `deposit_tier_*`
como um conjunto único: conjunto parcial (1 a 4 chaves) ou inconsistente
faz a leitura falhar de propósito (fail-closed) e as RPCs de pagamento
de pré-venda param de responder. Salvar campo a campo deixa o conjunto
parcial entre um salvamento e outro — qualquer uso da pré-venda nessa
janela (ou um salvamento interrompido) derruba o fluxo.

**Regra: aplicar sempre pela opção A.** O `.sql` é um único
`insert ... on conflict (key) do update` com as 10 chaves: ou entram
todas de uma vez, ou nenhuma — não existe estado parcial.

## Conferir depois de aplicar

1. No SQL Editor, rodar a mesma consulta do "Antes de aplicar": têm que
   voltar as 10 linhas com os valores da tabela acima.
2. No site público: o aviso "Fonte temporária" some; o simulador de Coins
   e a página de orçamento passam a mostrar a entrada escalonada
   (R$ 50 / R$ 100 / R$ 200) vinda do banco.
3. Em **Admin > Configurações**, os campos mostram os mesmos valores.

## Desfazer (se precisar voltar)

No SQL Editor, rodar:

```sql
delete from system_settings
where key in (
  'deposit_tier_1_max_price', 'deposit_tier_1_amount',
  'deposit_tier_2_max_price', 'deposit_tier_2_amount',
  'deposit_tier_3_amount', 'coins_cashback_base_percent',
  'coins_cashback_collector_percent', 'coins_cashback_legend_percent',
  'coins_usage_cap_percent', 'coins_plan_bonus_per_piece'
);
```

O site volta ao fallback local (com o aviso "Fonte temporária"). Nada
além dessas 10 chaves é tocado.

## O que isto NÃO muda

- Não libera a conta real no ar: a flag
  `VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE` continua desligada.
- Não resolve o progresso da Akatsuki por cliente (segue "a confirmar" —
  ver Fase 7 em `docs/TONART-HOME-MIGRATION.md`).
- Não publica nada: o PR #232 continua aguardando merge/deploy com ordem
  do dono.
