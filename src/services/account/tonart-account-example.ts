/**
 * Minha Conta (Nova Home) — conta de EXEMPLO, sem Supabase por enquanto.
 *
 * A página `/nova-home/minha-conta` mostra uma conta fictícia de
 * demonstração, com os dados verificados do briefing (nível Guardião,
 * 11/12 peças rumo ao Lenda, 164 Coins, cashback de 7%, pedido Zoro em
 * produção, coleção Akatsuki 4/12). Nada aqui é dado real de cliente:
 * não há nome, valor, data ou pedido inventado além do que o briefing
 * trouxe — e a página avisa que tudo é exemplo.
 *
 * Fonte única e versionada: `tonart-account-example.json`, validado
 * (falha fechada) como os demais manifestos do projeto
 * (`tonart-commercial-fallback.json`, `home-featured-models.json`).
 * Não há tabela no Supabase para a conta da Nova Home ainda: quando
 * houver, este serviço passa a tentar o banco primeiro e cair para o
 * exemplo com aviso, no padrão dos serviços comerciais. As regras de
 * Coins/entrada já seguem esse padrão — vêm de `useCoinsRules` /
 * `usePricingSettings` (banco primeiro, fallback local com aviso).
 */

import type { ProductionStage } from "@/types/production";
import manifest from "./tonart-account-example.json";

export const SUPPORTED_EXAMPLE_ACCOUNT_VERSION = 1;

export const EXAMPLE_ACCOUNT_STATUS = "EXEMPLO — DADOS FICTÍCIOS";

/**
 * Etapas do stepper de produção da conta de exemplo — subconjunto do
 * vocabulário canônico de `src/config/production-stages.ts` (do pedido
 * já em produção até a entrega). Os rótulos exibidos são os canônicos;
 * só a posição atual (etapa de exemplo) é provisória.
 */
export const EXAMPLE_ACCOUNT_PRODUCTION_STAGES: readonly ProductionStage[] = [
  "model_preparation",
  "printing",
  "post_processing",
  "painting",
  "quality_check",
  "packaging",
  "ready_to_ship",
  "shipped",
  "delivered",
];

export type ExampleAccountOrderStatus = "em_producao";

export interface ExampleAccountOrder {
  id: string;
  character: string;
  status: ExampleAccountOrderStatus;
  currentStage: ProductionStage;
  image: string;
  imageAlt: string;
}

export interface ExampleAccountAkatsuki {
  ownedCount: number;
  total: number;
  image: string;
  imageAlt: string;
}

export interface ExampleAccount {
  version: number;
  profile: {
    piecesReceived: number;
    coinsBalance: number;
  };
  orders: readonly ExampleAccountOrder[];
  akatsuki: ExampleAccountAkatsuki;
  coins: {
    balance: number;
    /** Extrato itemizado — vazio no exemplo: sem movimentações no briefing. */
    statement: readonly never[];
  };
}

function invalid(reason: string): Error {
  return new Error(`Conta de exemplo inválida: ${reason}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readManifestString(
  record: Record<string, unknown>,
  key: string,
): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw invalid(key);
  }
  return value;
}

function readManifestInt(
  record: Record<string, unknown>,
  key: string,
  { min, max }: { min: number; max?: number },
): number {
  const value = record[key];
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    (max !== undefined && value > max)
  ) {
    throw invalid(key);
  }
  return value;
}

/**
 * Valida o manifesto cru (JSON) e devolve a forma tipada. Falha fechada:
 * qualquer campo ausente, com tipo errado ou inconsistente lança erro em
 * vez de publicar um dado errado. Exportado para teste direto da validação.
 */
export function parseExampleAccountManifest(raw: unknown): ExampleAccount {
  if (!isRecord(raw)) {
    throw invalid("manifesto");
  }
  if (raw.version !== SUPPORTED_EXAMPLE_ACCOUNT_VERSION) {
    throw invalid("version");
  }
  if (raw.status !== EXAMPLE_ACCOUNT_STATUS) {
    throw invalid("status");
  }
  if (!isRecord(raw.profile)) {
    throw invalid("profile");
  }
  const piecesReceived = readManifestInt(raw.profile, "piecesReceived", {
    min: 0,
    max: 36,
  });
  const coinsBalance = readManifestInt(raw.profile, "coinsBalance", {
    min: 0,
  });

  if (!Array.isArray(raw.orders) || raw.orders.length === 0) {
    throw invalid("orders");
  }
  const orders: ExampleAccountOrder[] = raw.orders.map((entry) => {
    if (!isRecord(entry)) throw invalid("orders");
    const currentStage = readManifestString(entry, "currentStage");
    if (
      !EXAMPLE_ACCOUNT_PRODUCTION_STAGES.includes(
        currentStage as ProductionStage,
      )
    ) {
      throw invalid("orders.currentStage");
    }
    const status = readManifestString(entry, "status");
    if (status !== "em_producao") {
      throw invalid("orders.status");
    }
    const image = readManifestString(entry, "image");
    if (!image.startsWith("/nova-home/")) {
      throw invalid("orders.image");
    }
    return {
      id: readManifestString(entry, "id"),
      character: readManifestString(entry, "character"),
      status,
      currentStage: currentStage as ProductionStage,
      image,
      imageAlt: readManifestString(entry, "imageAlt"),
    };
  });

  if (!isRecord(raw.akatsuki)) {
    throw invalid("akatsuki");
  }
  const ownedCount = readManifestInt(raw.akatsuki, "ownedCount", {
    min: 0,
    max: 12,
  });
  const total = readManifestInt(raw.akatsuki, "total", { min: 1, max: 12 });
  if (ownedCount > total) {
    throw invalid("akatsuki.ownedCount");
  }
  const akatsukiImage = readManifestString(raw.akatsuki, "image");
  if (!akatsukiImage.startsWith("/nova-home/")) {
    throw invalid("akatsuki.image");
  }

  if (!isRecord(raw.coins)) {
    throw invalid("coins");
  }
  const balance = readManifestInt(raw.coins, "balance", { min: 0 });
  if (balance !== coinsBalance) {
    throw invalid("coins.balance");
  }
  if (!Array.isArray(raw.coins.statement)) {
    throw invalid("coins.statement");
  }

  return {
    version: SUPPORTED_EXAMPLE_ACCOUNT_VERSION,
    profile: { piecesReceived, coinsBalance },
    orders,
    akatsuki: {
      ownedCount,
      total,
      image: akatsukiImage,
      imageAlt: readManifestString(raw.akatsuki, "imageAlt"),
    },
    coins: { balance, statement: [] },
  };
}

let cachedAccount: ExampleAccount | null = null;

/** Conta de exemplo validada, do manifesto versionado. */
export function getExampleAccount(): ExampleAccount {
  if (!cachedAccount) {
    cachedAccount = parseExampleAccountManifest(manifest);
  }
  return cachedAccount;
}
