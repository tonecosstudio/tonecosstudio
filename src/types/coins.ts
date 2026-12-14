/**
 * Tipos compartilhados de Coins.
 *
 * O ledger vigente da TONART (saldo, extrato, crédito e estorno) vive em
 * `src/services/coins/tonecos-coins-service.ts` e tem tipos próprios.
 * Este arquivo guarda apenas:
 * - os tipos base de valor/identidade usados pelos dois mundos;
 * - os tipos do ledger legado `coin_transactions`, ainda lidos pela
 *   cadeia legada (hooks de assinatura e créditos administrativos);
 * - a resposta de saldo do adaptador de compatibilidade
 *   (`coins-balance-service`), que já lê do ledger vigente.
 *
 * O modelo antigo de compra de pacotes de Coins e de personagens com
 * Coins (CoinsPackage, UserCharacter, preços contextuais) foi aposentado
 * na frente COINS-2 (2026-12-14): o sistema decidido em 06/12/2026 não
 * vende pacotes nem vende peças em Coins — Coins são bônus/crédito com
 * teto de uso de 40% do valor da peça.
 *
 * @module types/coins
 */

// ============================================================================
// TIPOS BASE
// ============================================================================

/** Coins support exact hundredths, for example 237.50 Coins. */
export type CoinsAmount = number;

/**
 * ID de usuário (UUID)
 */
export type UserId = string;

/**
 * ID de transação (UUID)
 */
export type TransactionId = string;

// ============================================================================
// TRANSAÇÕES (ledger legado coin_transactions)
// ============================================================================

/**
 * Tipos de transação de coins
 */
export enum CoinsTransactionType {
  /** Compra de pacote de coins */
  PURCHASE = 'purchase',
  /** Gasto em personagem/coleção */
  SPEND = 'spend',
  /** Reembolso de coins */
  REFUND = 'refund',
  /** Ajuste manual pelo admin */
  ADMIN_ADJUSTMENT = 'adjustment',
  /** Crédito de assinatura (mensal) */
  SUBSCRIPTION_CREDIT = 'subscription_credit',
  /** Bônus promocional */
  BONUS = 'bonus',
}

/**
 * Transação de coins
 */
export interface CoinsTransaction {
  /** ID da transação */
  id: TransactionId;
  /** ID do usuário */
  user_id: UserId;
  /** Quantidade (positivo = crédito, negativo = débito) */
  amount: number;
  /** Tipo de transação */
  type: CoinsTransactionType;
  /** Descrição da transação */
  description: string;
  /** ID de referência (character_id, package_id, etc) */
  reference_id?: string | null;
  /** Tipo de referência (character, package, subscription, etc) */
  reference_type?: string | null;
  /** Data/hora da transação */
  created_at: string;
}

// ============================================================================
// RESPOSTAS DE API
// ============================================================================

/**
 * Resposta de saldo de coins
 */
export interface CoinsBalanceResponse {
  /** User id for this balance */
  user_id: UserId;
  /** Saldo atual */
  balance: CoinsAmount;
  /** Total positive Coins ledger entries */
  total_earned: CoinsAmount;
  /** Absolute total of negative Coins ledger entries */
  total_spent: CoinsAmount;
  /** Última atualização */
  last_updated: string | null;
  /** Database updated_at timestamp */
  updated_at: string | null;
}

/**
 * Resposta de lista de transações
 */
export interface CoinsTransactionsResponse {
  /** Lista de transações */
  transactions: CoinsTransaction[];
  /** Total de registros */
  total: number;
  /** Página atual */
  page: number;
  /** Registros por página */
  per_page: number;
  /** Tem próxima página? */
  has_next: boolean;
}
