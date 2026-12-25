import {
  pointsForPiece,
  rankForPoints,
  type RankLetter,
  type RankPointsRules,
} from "@/services/collector/rank-points";
import { collectionMoney } from "./collection-money";
import type { DeskDelivery } from "./collections-desk-service";
import { groupBy } from "./group-by";
import { laneOf, paidOf, type DeskOrder } from "./order-lanes";

/** Cliente como o painel recebe; `null` é o que o banco ainda não informa em lista. */
export type DeskCustomer = {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  isAdmin: boolean;
  note: string | null;
  /** Valor de cada peça na estante, para o rank. */
  piecePrices: Array<number | null> | null;
  coins: {
    balance: number;
    expiring: number;
    nextExpiryAt: string | null;
    earned: number;
    spent: number;
  } | null;
};

/** Situação do cliente, da que mais pede ação para a que menos pede. */
export const CUSTOMER_STATUS = {
  waiting: {
    label: "Esperando você",
    hint: "Tem orçamento, cobrança, comprovante ou envio parado na sua mão",
  },
  paying: { label: "Falta pagar", hint: "Já recebeu a cobrança" },
  making: { label: "Com peça em andamento", hint: "Em produção ou a caminho" },
  done: { label: "Em dia", hint: "Já recebeu peça e não tem nada aberto" },
  quiet: { label: "Sumido", hint: "Já comprou, mas não aparece há 6 meses" },
  new: { label: "Só cadastro", hint: "Ainda não comprou" },
} as const;
export type CustomerStatus = keyof typeof CUSTOMER_STATUS;
export const STATUS_ORDER = Object.keys(CUSTOMER_STATUS) as CustomerStatus[];

const DAY = 86_400_000;
const QUIET_DAYS = 180;

export type CustomerView = {
  customer: DeskCustomer;
  label: string;
  orders: DeskOrder[];
  /** Peças das assinaturas de coleção. */
  deliveries: DeskDelivery[];
  open: number;
  status: CustomerStatus;
  paid: number;
  owed: number;
  pieces: number | null;
  rank: RankLetter | null;
  lastActivity: string;
};

/** Pedido parado por falta de uma ação da equipe. */
export function waitsForTeam(order: DeskOrder): boolean {
  const lane = laneOf(order);
  return (
    lane === "answer" ||
    lane === "review" ||
    lane === "ship" ||
    ((lane === "payment" || lane === "balance") && !order.chargeSent)
  );
}

function statusOf(
  orders: DeskOrder[],
  deliveries: DeskDelivery[],
  pieces: number,
  lastActivity: string,
  now: number,
): CustomerStatus {
  const lanes = orders.map(laneOf);
  if (orders.some(waitsForTeam)) return "waiting";
  if (
    lanes.some((lane) => lane === "payment" || lane === "balance") ||
    collectionMoney(deliveries, new Date(now)).due.subscriptions > 0
  )
    return "paying";
  if (
    lanes.some((lane) => lane === "production" || lane === "transit") ||
    deliveries.some((item) => item.status !== "delivered")
  )
    return "making";
  if (!lanes.includes("done") && pieces === 0) return "new";
  return now - Date.parse(lastActivity) > QUIET_DAYS * DAY ? "quiet" : "done";
}

/** O que ainda falta entrar em dinheiro nos pedidos com valor definido. */
export const owedOf = (order: DeskOrder): number =>
  ["answer", "done", "closed"].includes(laneOf(order))
    ? 0
    : Math.max(0, (order.total ?? 0) - order.coinsUsed - paidOf(order));

export function viewCustomer(
  customer: DeskCustomer,
  orders: DeskOrder[],
  points: RankPointsRules,
  deliveries: DeskDelivery[] = [],
  now = Date.now(),
): CustomerView {
  const prices = customer.piecePrices;
  const plans = collectionMoney(deliveries, new Date(now));
  const lastActivity = [
    customer.createdAt,
    customer.lastSeenAt,
    ...orders.map((order) => order.createdAt),
  ]
    .filter((value): value is string => value !== null)
    .reduce((latest, value) =>
      Date.parse(value) > Date.parse(latest) ? value : latest,
    );
  return {
    customer,
    label: customer.name || customer.email,
    orders,
    deliveries,
    open: orders.filter((order) => !["done", "closed"].includes(laneOf(order)))
      .length,
    status: statusOf(
      orders,
      deliveries,
      prices?.length ?? 0,
      lastActivity,
      now,
    ),
    paid: orders.reduce((sum, order) => sum + paidOf(order), plans.received),
    owed: orders.reduce((sum, order) => sum + owedOf(order), plans.owed),
    pieces: prices?.length ?? null,
    rank:
      prices &&
      rankForPoints(
        prices.reduce<number>(
          (sum, price) => sum + pointsForPiece(price, points),
          0,
        ),
        points,
      ),
    lastActivity,
  };
}

export function viewCustomers(
  customers: DeskCustomer[],
  orders: DeskOrder[],
  points: RankPointsRules,
  deliveries: DeskDelivery[] = [],
  now = Date.now(),
): CustomerView[] {
  const byUser = groupBy(orders, (order) => order.userId);
  const plans = groupBy(deliveries, (item) => item.userId);
  return customers.map((customer) =>
    viewCustomer(
      customer,
      byUser.get(customer.id) ?? [],
      points,
      plans.get(customer.id),
      now,
    ),
  );
}

export const COIN_FILTERS = {
  any: "Coins: todos",
  with: "Com saldo",
  expiring: "Vencendo em 30 dias",
  none: "Sem saldo",
} as const;
export type CoinFilter = keyof typeof COIN_FILTERS;

export const CUSTOMER_SORTS = {
  recent: "Atividade mais recente",
  status: "Precisa de ação primeiro",
  paid: "Quem mais comprou",
  coins: "Mais Coins",
  name: "Nome",
  newest: "Cadastro mais novo",
} as const;
export type CustomerSort = keyof typeof CUSTOMER_SORTS;

export const plainText = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const matches = (text: string, search: string) => {
  const plain = plainText(text);
  return plainText(search)
    .split(/\s+/)
    .every((word) => plain.includes(word));
};
const digits = (text: string) => text.replace(/\D/g, "");

export function findCustomers(
  views: CustomerView[],
  filter: {
    search: string;
    status: CustomerStatus | null;
    rank: RankLetter | null;
    coins: CoinFilter;
  },
): CustomerView[] {
  const phone = digits(filter.search);
  return views.filter(({ customer, status, rank }) => {
    const text = `${customer.name ?? ""} ${customer.email} ${customer.city ?? ""} ${customer.state ?? ""}`;
    if (
      filter.search.trim() &&
      !matches(text, filter.search) &&
      !(phone.length >= 4 && digits(customer.phone ?? "").includes(phone))
    )
      return false;
    if (filter.status && status !== filter.status) return false;
    if (filter.rank && rank !== filter.rank) return false;
    const coins = customer.coins;
    if (filter.coins === "with") return (coins?.balance ?? 0) > 0;
    if (filter.coins === "expiring") return (coins?.expiring ?? 0) > 0;
    if (filter.coins === "none") return coins !== null && coins.balance === 0;
    return true;
  });
}

const newer = (a: string, b: string) => Date.parse(b) - Date.parse(a);
export function sortCustomers(
  views: CustomerView[],
  sort: CustomerSort,
): CustomerView[] {
  const by: Record<CustomerSort, (a: CustomerView, b: CustomerView) => number> =
    {
      recent: () => 0,
      status: (a, b) =>
        STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
      paid: (a, b) => b.paid - a.paid,
      coins: (a, b) =>
        (b.customer.coins?.balance ?? 0) - (a.customer.coins?.balance ?? 0),
      name: (a, b) => a.label.localeCompare(b.label, "pt-BR"),
      newest: (a, b) => newer(a.customer.createdAt, b.customer.createdAt),
    };
  return [...views].sort(
    (a, b) => by[sort](a, b) || newer(a.lastActivity, b.lastActivity),
  );
}

/** Planilha para Excel em português: ponto e vírgula, e nada que vire fórmula. */
export function customersSheet(views: CustomerView[]): string {
  const cell = (value: string | number | null) => {
    const text =
      typeof value === "number"
        ? String(value).replace(".", ",")
        : (value ?? "");
    const safe =
      typeof value === "string" && /^[=+\-@\t\r]/.test(text)
        ? `'${text}`
        : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
  const rows = views.map((view) => [
    view.customer.name,
    view.customer.email,
    view.customer.phone,
    view.customer.city,
    view.customer.state,
    CUSTOMER_STATUS[view.status].label,
    view.rank,
    view.orders.length,
    view.paid,
    view.owed,
    view.customer.coins?.balance ?? null,
    day(view.customer.createdAt),
    day(view.lastActivity),
  ]);
  const head = [
    "Nome",
    "E-mail",
    "Telefone",
    "Cidade",
    "Estado",
    "Situação",
    "Rank",
    "Pedidos",
    "Pago",
    "Falta pagar",
    "Coins",
    "Cliente desde",
    "Última atividade",
  ];
  return (
    "\ufeff" +
    [head, ...rows].map((row) => row.map(cell).join(";")).join("\r\n")
  );
}
