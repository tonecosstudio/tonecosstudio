import { matches } from "./customers";

/** Vendas de antes do site. Ficam fora de pagamento, Coins, rank e estante. */
export const PAST_STATUS = {
  awaiting_payment: "Falta pagar",
  confirmed: "Confirmado",
  paid: "Pago",
  production: "Em produção",
  shipped: "Enviado, falta confirmar",
  delivered: "Entregue",
  cancelled: "Cancelado",
} as const;
export type PastStatus = keyof typeof PAST_STATUS;
export const PAST_STATUS_ORDER = Object.keys(PAST_STATUS) as PastStatus[];

export type PastCustomer = {
  id: string;
  name: string;
  instagram: string | null;
  city: string | null;
  problem: boolean;
  note: string | null;
};
export type PastOrder = {
  number: number;
  customerId: string;
  piece: string;
  scale: string | null;
  pieces: number;
  amount: number | null;
  orderedOn: string | null;
  status: PastStatus;
  note: string | null;
};
export type PastSales = { customers: PastCustomer[]; orders: PastOrder[] };

export type PastGroup =
  | "problem"
  | "to_deliver"
  | "shipped"
  | "unpaid"
  | "delivered"
  | "cancelled";
/** Os grupos da tela, na ordem do que pede mais atenção. A cor vem de `tone`. */
export const PAST_GROUPS: Record<PastGroup, { label: string; tone: string }> = {
  problem: { label: "Com reclamação", tone: "waiting" },
  to_deliver: { label: "Falta entregar", tone: "making" },
  shipped: { label: "Falta confirmar", tone: "paying" },
  unpaid: { label: "Falta pagar", tone: "new" },
  delivered: { label: "Entregue", tone: "done" },
  cancelled: { label: "Cancelado", tone: "quiet" },
};
export const PAST_GROUP_ORDER = Object.keys(PAST_GROUPS) as PastGroup[];

const GROUP_OF: Record<PastStatus, PastGroup> = {
  awaiting_payment: "unpaid",
  confirmed: "to_deliver",
  paid: "to_deliver",
  production: "to_deliver",
  shipped: "shipped",
  delivered: "delivered",
  cancelled: "cancelled",
};
export const pastGroupOf = (status: PastStatus) => GROUP_OF[status];

export type PastView = {
  customer: PastCustomer;
  orders: PastOrder[];
  groups: Set<PastGroup>;
  /** Soma dos pedidos com valor conhecido, sem os cancelados. */
  total: number;
  /** Pedidos em que o valor não foi encontrado. */
  unpriced: number;
  lastOrderOn: string | null;
};

const valid = (orders: PastOrder[]) =>
  orders.filter((order) => order.status !== "cancelled");
export const pastTotal = (orders: PastOrder[]) =>
  valid(orders).reduce((sum, order) => sum + (order.amount ?? 0), 0);

export function viewPastSales({ customers, orders }: PastSales): PastView[] {
  const byCustomer = new Map<string, PastOrder[]>();
  for (const order of orders)
    byCustomer.set(order.customerId, [
      ...(byCustomer.get(order.customerId) ?? []),
      order,
    ]);
  return customers.map((customer) => {
    const own = (byCustomer.get(customer.id) ?? []).sort((a, b) =>
      (b.orderedOn ?? "").localeCompare(a.orderedOn ?? ""),
    );
    const groups = new Set(own.map((order) => GROUP_OF[order.status]));
    if (customer.problem) groups.add("problem");
    return {
      customer,
      orders: own,
      groups,
      total: pastTotal(own),
      unpriced: valid(own).filter((order) => order.amount === null).length,
      lastOrderOn: own[0]?.orderedOn ?? null,
    };
  });
}

export const PAST_SORTS = {
  newest: "Mais novos primeiro",
  oldest: "Mais antigos primeiro",
  value: "Maior valor",
  name: "Nome",
} as const;
export type PastSort = keyof typeof PAST_SORTS;

export function findPastSales(
  views: PastView[],
  search: string,
  group: PastGroup | null,
  sort: PastSort,
): PastView[] {
  const byName = (a: PastView, b: PastView) =>
    a.customer.name.localeCompare(b.customer.name, "pt-BR");
  // Quem não tem data vai para o fim nas duas ordens.
  const byDate = (direction: 1 | -1) => (a: PastView, b: PastView) =>
    a.lastOrderOn && b.lastOrderOn
      ? direction * a.lastOrderOn.localeCompare(b.lastOrderOn)
      : Number(Boolean(b.lastOrderOn)) - Number(Boolean(a.lastOrderOn));
  const order = {
    newest: byDate(-1),
    oldest: byDate(1),
    value: (a: PastView, b: PastView) => b.total - a.total,
    name: byName,
  }[sort];
  return views
    .filter(
      (view) =>
        (group === null || view.groups.has(group)) &&
        matches(
          [
            view.customer.name,
            view.customer.instagram,
            view.customer.city,
            ...view.orders.flatMap((item) => [item.piece, item.number]),
          ].join(" "),
          search,
        ),
    )
    .sort((a, b) => order(a, b) || byName(a, b));
}

/** Primeiro nome para cumprimentar. Apelido de conta e registro sem nome ficam sem. */
export function greetingName(name: string): string {
  const first = name
    .normalize("NFKC")
    .replace(/^(dra?|sra?)\.?\s+/i, "")
    .split(/\s+/)[0];
  return name.startsWith("Sem nome") || !/^\p{Lu}\p{Ll}+$/u.test(first)
    ? ""
    : first;
}

const MESSAGE_ORDER = ["to_deliver", "shipped", "unpaid"] as const;
const PAST_MESSAGE: Record<(typeof MESSAGE_ORDER)[number], string> = {
  to_deliver:
    "ainda aparece em aberto. Você já recebeu? Se não, me responde aqui que eu te passo a situação.",
  shipped: "aparece como enviado. Chegou tudo certo?",
  unpaid: "aparece sem pagamento confirmado. Você ainda quer seguir com ele?",
};

/** Texto para mandar no direct. Não promete prazo nem devolução. */
export function pastMessage(view: PastView): string | null {
  const name = greetingName(view.customer.name);
  const hello = `Oi${name && `, ${name}`}! Aqui é da TONART Studio. Estou revendo os pedidos antigos, um por um`;
  const group = MESSAGE_ORDER.find((key) => view.groups.has(key));
  const pieces = view.orders
    .filter((order) => GROUP_OF[order.status] === group)
    .map((order) => order.piece)
    .filter((piece) => !/não identificad/i.test(piece))
    .join(", ");
  const about = pieces ? `o seu (${pieces})` : "o seu";
  if (view.customer.problem)
    return `${hello}, e quero resolver ${about} com você. Pode me contar como está hoje e como prefere resolver?`;
  return group ? `${hello}, e ${about} ${PAST_MESSAGE[group]}` : null;
}

export type PastSalesFile = {
  customers: Array<Omit<PastCustomer, "id">>;
  orders: Array<Omit<PastOrder, "customerId"> & { customer: string }>;
};

/** Confere o arquivo antes de mandar ao banco. O erro já sai no texto da tela. */
export function readPastSalesFile(text: string): PastSalesFile {
  const refuse = (reason: string): never => {
    throw new Error(`Confira: ${reason}`);
  };
  let data: Partial<PastSalesFile> & { format?: string };
  try {
    data = JSON.parse(text);
  } catch {
    return refuse("esse arquivo não é uma lista de vendas antigas.");
  }
  if (
    data?.format !== "tonart-vendas-antigas" ||
    !Array.isArray(data.customers) ||
    !Array.isArray(data.orders)
  )
    return refuse("esse arquivo não é uma lista de vendas antigas.");
  const names = new Set(data.customers.map((customer) => customer.name));
  for (const order of data.orders) {
    if (!names.has(order.customer))
      return refuse(`o pedido ${order.number} está sem cliente.`);
    if (!(order.status in PAST_STATUS))
      return refuse(`o pedido ${order.number} está com situação desconhecida.`);
  }
  return { customers: data.customers, orders: data.orders };
}
