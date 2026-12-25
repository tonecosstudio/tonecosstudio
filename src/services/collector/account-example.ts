import type {
  RealTonecosAccount,
  RealTonecosAccountOrder,
} from "@/services/account/tonart-real-account";

/** Conta fictícia do ambiente local. Só entra no build de desenvolvimento. */
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

const order = (
  data: Pick<RealTonecosAccountOrder, "id" | "modelSummary" | "currentStage"> &
    Partial<RealTonecosAccountOrder>,
): RealTonecosAccountOrder => ({
  createdAt: ago(30),
  status: "answered",
  items: [],
  quotedAmount: null,
  depositAmount: null,
  remainingAmount: null,
  paymentStatus: null,
  trackingCode: null,
  trackingCarrier: null,
  ...data,
});

function buildExample(): RealTonecosAccount {
  return {
    displayName: "Marina Oliveira",
    email: "marina.oliveira@tonart.local",
    coinsBalance: 85,
    coinsTotalEarned: 163,
    coinsTotalSpent: 78,
    coinsTotalExpired: 0,
    coinsNextExpiryAt: new Date(Date.now() + 96 * DAY).toISOString(),
    coinEntries: [
      {
        id: "c1",
        delta: 10,
        type: "shipment_bonus",
        reason: "Bônus da coleção Noites de Gotham, peça 1",
        createdAt: ago(12),
      },
      {
        id: "c2",
        delta: -78,
        type: "purchase_spend",
        reason: "Desconto no pedido Kratos 6 Diorama",
        createdAt: ago(41),
      },
      {
        id: "c3",
        delta: 10,
        type: "admin_credit",
        reason: "Presente de aniversário",
        createdAt: ago(46),
      },
      {
        id: "c4",
        delta: 62,
        type: "admin_credit",
        reason: "Cashback do pedido Hulk gigante",
        createdAt: ago(120),
      },
      {
        id: "c5",
        delta: 81,
        type: "admin_credit",
        reason: "Boas-vindas ao programa de Coins",
        createdAt: ago(160),
      },
    ],
    orders: [
      order({
        id: "o1",
        modelSummary: "Kratos 6 Diorama",
        currentStage: "painting",
        createdAt: ago(41),
        quotedAmount: 880,
        depositAmount: 100,
        remainingAmount: 780,
        paymentStatus: "deposit_paid",
      }),
      order({
        id: "o2",
        modelSummary: "Asa Noturna",
        currentStage: null,
        createdAt: ago(3),
        quotedAmount: 420,
        depositAmount: 50,
        remainingAmount: 370,
        paymentStatus: "pending",
      }),
      order({
        id: "o4",
        modelSummary: "Batfamília",
        currentStage: "shipped",
        createdAt: ago(74),
        quotedAmount: 640,
        depositAmount: 100,
        remainingAmount: 0,
        paymentStatus: "fully_paid",
        trackingCode: "BR123456789BR",
        trackingCarrier: "Correios",
      }),
    ],
    coinEntriesHasMore: false,
  };
}

/** Um estado só: o que o painel de exemplo muda aparece na conta de exemplo. */
let state: RealTonecosAccount | null = null;
const current = () => (state ??= buildExample());
export const exampleAccount = (): RealTonecosAccount =>
  structuredClone(current());
export function patchExampleOrder(
  id: string,
  patch: Partial<RealTonecosAccountOrder>,
) {
  current().orders = current().orders.map((item) =>
    item.id === id ? { ...item, ...patch } : item,
  );
}
export function addExampleCoins(
  delta: number,
  reason: string,
  type: RealTonecosAccount["coinEntries"][number]["type"],
) {
  const account = current();
  account.coinsBalance += delta;
  if (delta > 0) account.coinsTotalEarned += delta;
  else account.coinsTotalSpent -= delta;
  account.coinEntries = [
    {
      id: `c${account.coinEntries.length + 1}`,
      delta,
      type,
      reason,
      createdAt: new Date().toISOString(),
    },
    ...account.coinEntries,
  ];
}

const coinsUsed = new Map<string, number>();
export const exampleCoinsUsed = (id: string) => coinsUsed.get(id) ?? 0;
/** Usa Coins num pedido de exemplo; zero devolve. */
export function setExampleCoinsUsed(id: string, amount: number) {
  const change = amount - exampleCoinsUsed(id);
  const found = current().orders.find((item) => item.id === id);
  if (!found || change === 0) return;
  coinsUsed.set(id, amount);
  patchExampleOrder(id, {
    remainingAmount: (found.remainingAmount ?? 0) - change,
  });
  addExampleCoins(
    -change,
    change > 0
      ? `Coins usados em ${found.modelSummary}`
      : `Coins devolvidos de ${found.modelSummary}`,
    change > 0 ? "purchase_spend" : "purchase_reversal",
  );
}

/** Fotos do exemplo, por id do pedido. */
export const EXAMPLE_COVERS: Record<string, string> = {
  o1: "/home-rank/kratos.webp",
};
