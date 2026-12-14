import { CoinsTransactionType } from "@/types/coins";

export interface CoinLedgerTransaction {
  amount: number;
  transaction_type?: string | null;
  type?: string | null;
}

export interface CoinLedgerSummary {
  totalEarned: number;
  grossSpent: number;
  totalRefunded: number;
  totalSpent: number;
  netBalance: number;
}

function getTransactionType(transaction: CoinLedgerTransaction): string {
  return transaction.transaction_type ?? transaction.type ?? "";
}

export function getCoinLedgerCreditAmount(transaction: CoinLedgerTransaction): number {
  const type = getTransactionType(transaction);

  if (type === CoinsTransactionType.SPEND || type === CoinsTransactionType.REFUND) {
    return 0;
  }

  return transaction.amount > 0 ? transaction.amount : 0;
}

export function getCoinLedgerSpendAmount(transaction: CoinLedgerTransaction): number {
  return getTransactionType(transaction) === CoinsTransactionType.SPEND
    ? Math.abs(transaction.amount)
    : 0;
}

export function getCoinLedgerRefundAmount(transaction: CoinLedgerTransaction): number {
  return getTransactionType(transaction) === CoinsTransactionType.REFUND
    ? Math.abs(transaction.amount)
    : 0;
}

export function summarizeCoinLedger(
  transactions: readonly CoinLedgerTransaction[]
): CoinLedgerSummary {
  return transactions.reduce<CoinLedgerSummary>(
    (summary, transaction) => {
      const creditAmount = getCoinLedgerCreditAmount(transaction);
      const spendAmount = getCoinLedgerSpendAmount(transaction);
      const refundAmount = getCoinLedgerRefundAmount(transaction);

      const grossSpent = summary.grossSpent + spendAmount;
      const totalRefunded = summary.totalRefunded + refundAmount;

      return {
        totalEarned: summary.totalEarned + creditAmount,
        grossSpent,
        totalRefunded,
        totalSpent: Math.max(grossSpent - totalRefunded, 0),
        netBalance: summary.netBalance + creditAmount + refundAmount - spendAmount,
      };
    },
    {
      totalEarned: 0,
      grossSpent: 0,
      totalRefunded: 0,
      totalSpent: 0,
      netBalance: 0,
    }
  );
}

// ============================================================================
// Validade de bônus e gasto FIFO — espelho puro da migration
// `20261214120000_tonecos_coins_bonus_validity_fifo.sql` (COINS-3).
//
// A autoridade é o SQL (`private_api.tonecos_coin_lot_balances`): o saldo
// disponível deriva de um replay FIFO do ledger imutável. Cada crédito é
// um lote; cada débito consome os lotes mais antigos que ainda estavam
// dentro da validade no instante do próprio débito (um débito nunca gasta
// um lote já vencido). Lote sem `expiresAt` nunca vence (Coins comprados,
// créditos manuais e refunds); lote de bônus vence 12 meses após a
// concessão. Este espelho existe para exibição/prévia e para provar a
// matemática em teste — nunca substitui o saldo do servidor.
// ============================================================================

/** Lançamento do ledger vigente, com sinal, para o replay de lotes. */
export interface CoinWalletEntry {
  /** Quantia com sinal em Coins (positivo = lote de crédito, negativo = débito). */
  delta: number;
  /** Instante do lançamento (ISO). A ordem do replay é (createdAt, id, entrada). */
  createdAt: string;
  /** Desempate estável do replay quando dois lançamentos dividem o instante. */
  id?: string | null;
  /** Instante em que o lote vence; null/ausente = nunca vence. Só créditos têm validade. */
  expiresAt?: string | null;
}

/** Restante de um lote de crédito após o replay FIFO. */
export interface CoinLotBalance {
  creditedAt: string;
  expiresAt: string | null;
  remaining: number;
}

/** Totais da carteira em um instante, derivados dos lotes. */
export interface CoinWalletSummary {
  lots: CoinLotBalance[];
  /** Saldo disponível (gastável) no instante pedido. */
  balance: number;
  /** Restante não consumido cuja validade já venceu. */
  totalExpired: number;
  /** Próximo vencimento futuro entre os lotes que ainda têm saldo. */
  nextExpiryAt: string | null;
}

const hundredths = (value: number): number => Math.round(value * 100) / 100;

/**
 * Reexecuta o ledger até `at` e devolve os lotes com restante > 0, em
 * ordem FIFO (mais antigo primeiro). Mesma semântica do SQL.
 */
export function simulateCoinLots(
  entries: readonly CoinWalletEntry[],
  at: string,
): CoinLotBalance[] {
  const atMs = Date.parse(at);
  const ordered = entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => Date.parse(entry.createdAt) <= atMs)
    .sort((a, b) => {
      const byTime = Date.parse(a.entry.createdAt) - Date.parse(b.entry.createdAt);
      if (byTime !== 0) return byTime;
      const byId = (a.entry.id ?? "").localeCompare(b.entry.id ?? "");
      return byId !== 0 ? byId : a.index - b.index;
    });
  const lots: CoinLotBalance[] = [];
  for (const { entry } of ordered) {
    if (entry.delta > 0) {
      lots.push({
        creditedAt: entry.createdAt,
        expiresAt: entry.expiresAt ?? null,
        remaining: hundredths(entry.delta),
      });
      continue;
    }
    let need = hundredths(-entry.delta);
    const debitAtMs = Date.parse(entry.createdAt);
    for (const lot of lots) {
      if (need <= 0) break;
      if (lot.remaining <= 0) continue;
      if (lot.expiresAt !== null && Date.parse(lot.expiresAt) <= debitAtMs) {
        continue;
      }
      const take = Math.min(lot.remaining, need);
      lot.remaining = hundredths(lot.remaining - take);
      need = hundredths(need - take);
    }
  }
  return lots.filter((lot) => lot.remaining > 0);
}

/** Totais da carteira em `at`: disponível, vencido e próximo vencimento. */
export function summarizeCoinWallet(
  entries: readonly CoinWalletEntry[],
  at: string,
): CoinWalletSummary {
  const atMs = Date.parse(at);
  const lots = simulateCoinLots(entries, at);
  let balance = 0;
  let totalExpired = 0;
  let nextExpiryAt: string | null = null;
  for (const lot of lots) {
    if (lot.expiresAt !== null && Date.parse(lot.expiresAt) <= atMs) {
      totalExpired = hundredths(totalExpired + lot.remaining);
      continue;
    }
    balance = hundredths(balance + lot.remaining);
    if (
      lot.expiresAt !== null &&
      (nextExpiryAt === null || Date.parse(lot.expiresAt) < Date.parse(nextExpiryAt))
    ) {
      nextExpiryAt = lot.expiresAt;
    }
  }
  return { lots, balance, totalExpired, nextExpiryAt };
}

/** Um lote que um gasto FIFO consumiria, do mais antigo para o mais novo. */
export interface CoinFifoSpendAllocation {
  creditedAt: string;
  expiresAt: string | null;
  amount: number;
}

/** Plano de gasto FIFO: quanto cada lote cobre e quanto falta. */
export interface CoinFifoSpendPlan {
  allocations: CoinFifoSpendAllocation[];
  covered: number;
  missing: number;
}

/**
 * Alocação que um gasto de `amount` em `at` consumiria: lotes válidos
 * mais antigos primeiro. `missing > 0` quando o saldo disponível não
 * cobre o gasto — mesma regra de `private_api.tonecos_coin_fifo_plan`.
 */
export function planFifoCoinSpend(
  entries: readonly CoinWalletEntry[],
  amount: number,
  at: string,
): CoinFifoSpendPlan {
  const atMs = Date.parse(at);
  const spendable = simulateCoinLots(entries, at).filter(
    (lot) => lot.expiresAt === null || Date.parse(lot.expiresAt) > atMs,
  );
  const allocations: CoinFifoSpendAllocation[] = [];
  let need = hundredths(amount);
  let covered = 0;
  for (const lot of spendable) {
    if (need <= 0) break;
    const take = Math.min(lot.remaining, need);
    allocations.push({
      creditedAt: lot.creditedAt,
      expiresAt: lot.expiresAt,
      amount: take,
    });
    covered = hundredths(covered + take);
    need = hundredths(need - take);
  }
  return { allocations, covered, missing: Math.max(need, 0) };
}
