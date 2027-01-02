import type { TonartAdminCoinEntry } from "@/services/admin/overview/tonart-admin-workspace-service";
import { exampleAccount } from "@/services/collector/account-example";
import {
  exampleCollectorPieces,
  type CollectorPiece,
} from "@/services/collector/collector-service";
import type { DeskCustomer } from "./customers";
import type { CatalogRow } from "./catalog-desk-service";
import type { DeskOrder } from "./order-lanes";
import type { PastSales } from "./past-sales";

const PAST: PastSales = {
  customers: [
    {
      id: "past-1",
      name: "Otávio Prado",
      instagram: "otavio.exemplo",
      city: "Santos",
      problem: true,
      note: "Pediu reembolso em março. Peça pronta, falta combinar o envio.",
    },
    {
      id: "past-2",
      name: "Helena Duarte",
      instagram: null,
      city: null,
      problem: false,
      note: null,
    },
    {
      id: "past-3",
      name: "Bruno Falcão",
      instagram: "bruno.exemplo",
      city: null,
      problem: false,
      note: null,
    },
  ],
  orders: [
    {
      number: 41,
      customerId: "past-1",
      piece: "Wolverine + Hulk",
      scale: "1/10",
      pieces: 2,
      amount: 650,
      orderedOn: "2025-08-14",
      status: "production",
      note: "Entrada de R$ 100 recebida.",
    },
    {
      number: 12,
      customerId: "past-1",
      piece: "Batman",
      scale: null,
      pieces: 1,
      amount: null,
      orderedOn: null,
      status: "delivered",
      note: null,
    },
    {
      number: 38,
      customerId: "past-2",
      piece: "Mulher-Maravilha",
      scale: null,
      pieces: 1,
      amount: 320,
      orderedOn: "2025-05-02",
      status: "shipped",
      note: null,
    },
    {
      number: 7,
      customerId: "past-3",
      piece: "Jaspion",
      scale: "15 cm",
      pieces: 1,
      amount: 135,
      orderedOn: "2023-02-20",
      status: "delivered",
      note: null,
    },
  ],
};
/** Dados fictícios do painel no ambiente local. Só no build de desenvolvimento. */
const ago = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString();
const PEOPLE = [
  ["marina", "Marina Oliveira", "marina.oliveira@tonart.local"],
  ["rafael", "Rafael Souza", "rafael.souza@tonart.local"],
  ["bia", "Beatriz Lima", "bia.lima@tonart.local"],
  ["caio", "Caio Mendes", "caio.mendes@tonart.local"],
  ["lucas", "Lucas Ferreira", "lucas.ferreira@tonart.local"],
  ["ana", "Ana Paula Reis", "ana.reis@tonart.local"],
  ["tiago", "Tiago Nunes", "tiago.nunes@tonart.local"],
  ["julia", null, "julia.k@tonart.local"],
  ["pedro", "Pedro Albuquerque", "pedro.albuquerque@tonart.local"],
] as const;
/** Cidade, dias desde o cadastro, dias desde a última visita, saldo, a vencer, peças antigas e anotação. */
const FACTS: Array<
  [
    string | null,
    string | null,
    number,
    number,
    number,
    number,
    number[],
    string | null,
  ]
> = [
  ["São Paulo", "SP", 200, 0, 85, 10, [], "Prefere base escura. Coleciona DC."],
  ["Curitiba", "PR", 155, 1, 0, 0, [420], null],
  [
    "Belo Horizonte",
    "MG",
    390,
    3,
    240,
    60,
    [520, 640, 880, 300, 450],
    "Sempre paga no mesmo dia.",
  ],
  ["Recife", "PE", 65, 4, 0, 0, [], null],
  [
    "Porto Alegre",
    "RS",
    720,
    12,
    312,
    0,
    [980, 1200, 880, 760, 640, 520, 900, 1100, 480, 700],
    "Quer avisar quando sair algo de Berserk.",
  ],
  ["Salvador", "BA", 510, 236, 46, 46, [300, 380], null],
  ["Campinas", "SP", 88, 9, 12, 0, [240], null],
  [null, null, 6, 6, 0, 0, [], null],
  [null, null, 21, 20, 0, 0, [], null],
];

function order(
  id: string,
  person: number,
  title: string,
  days: number,
  data: Partial<DeskOrder>,
): DeskOrder {
  return {
    id,
    userId: PEOPLE[person][0],
    customerName: PEOPLE[person][1] ?? null,
    customerEmail: PEOPLE[person][2],
    whatsapp: "11900000000",
    postalCode: "01401000",
    createdAt: ago(days),
    status: "answered",
    title,
    items: [
      {
        slug: title
          .toLowerCase()
          .normalize("NFD")
          .replace(/[^a-z0-9]+/g, "-"),
        name: title,
        quantity: 1,
      },
    ],
    notes: null,
    scale: "1/6",
    finishing: "pintado",
    isPreorder: true,
    total: null,
    deposit: null,
    remaining: null,
    coinsUsed: 0,
    paymentStatus: "pending",
    readyForFinal: false,
    voucher: null,
    voucherRejection: null,
    chargeSent: false,
    payOnline: false,
    responseMessage: null,
    offer: null,
    shipping: null,
    canCancel: false,
    stage: null,
    trackingCode: null,
    trackingCarrier: null,
    ...data,
  };
}
/** Os quatro primeiros são os mesmos pedidos da conta de exemplo da Marina. */
function build() {
  const mine = new Map(exampleAccount().orders.map((item) => [item.id, item]));
  const fromAccount = (
    id: string,
    days: number,
    data: Partial<DeskOrder> = {},
  ) => {
    const item = mine.get(id)!;
    return order(id, 0, item.modelSummary, days, {
      total: item.quotedAmount,
      deposit: item.depositAmount,
      remaining:
        item.quotedAmount === null || item.depositAmount === null
          ? null
          : item.quotedAmount - item.depositAmount,
      paymentStatus: item.paymentStatus,
      stage: item.currentStage,
      trackingCode: item.trackingCode,
      trackingCarrier: item.trackingCarrier,
      ...data,
    });
  };
  const orders = [
    order("p1", 1, "Roronoa Zoro 3 Diorama", 0.2, {
      status: "pending",
      paymentStatus: null,
      notes: "Dá para fazer com o efeito das espadas em verde transparente?",
    }),
    order("p2", 2, "DigiDestined Diorama", 1.4, {
      status: "pending",
      paymentStatus: null,
      scale: "a definir",
      items: [
        {
          slug: "digidestined-diorama",
          name: "DigiDestined Diorama",
          quantity: 2,
        },
      ],
    }),
    fromAccount("o2", 3),
    order("p3", 3, "Johnny Silverhand", 4, {
      total: 640,
      deposit: 100,
      remaining: 540,
      paymentStatus: "under_review",
      voucher: { type: "deposit", path: "exemplo" },
      chargeSent: true,
    }),
    fromAccount("o1", 41),
    order("p4", 1, "Bane", 26, {
      total: 520,
      deposit: 100,
      remaining: 420,
      paymentStatus: "deposit_paid",
      stage: "printing",
    }),
    order("p5", 2, "Bane e Batman", 58, {
      total: 980,
      deposit: 100,
      remaining: 880,
      paymentStatus: "deposit_paid",
      stage: "packaging",
      readyForFinal: true,
    }),
    fromAccount("o4", 74),
    order("p6", 4, "Guts, a armadura", 12, {
      total: 1200,
      deposit: 100,
      remaining: 1100,
      chargeSent: true,
    }),
    order("p7", 6, "Doctor Doom", 96, {
      total: 640,
      deposit: 100,
      remaining: 0,
      paymentStatus: "fully_paid",
      stage: "ready_to_ship",
    }),
    order("p8", 5, "Mulher Maravilha", 236, {
      total: 380,
      deposit: 50,
      remaining: 0,
      paymentStatus: "fully_paid",
      stage: "delivered",
    }),
    order("p9", 2, "Venom sentado", 130, {
      total: 450,
      deposit: 50,
      remaining: 0,
      paymentStatus: "fully_paid",
      stage: "delivered",
    }),
    order("p10", 4, "Hulk gigante", 160, {
      total: 980,
      deposit: 100,
      remaining: 0,
      paymentStatus: "fully_paid",
      stage: "delivered",
    }),
  ];
  const pieces = FACTS.flatMap(([, , since, , , , prices], index) =>
    prices.map((priceBrl, at): CollectorPiece & { userId: string } => ({
      id: `peca-${index}-${at}`,
      userId: PEOPLE[index][0],
      title: [
        "Hulk gigante",
        "Venom sentado",
        "Batman no telhado",
        "Kratos e Atreus",
        "Darth Vader",
      ][at % 5],
      modelSlug: null,
      priceBrl,
      receivedOn: ago(Math.max(10, since - at * 40)).slice(0, 10),
      origin: at === 0 ? "before_site" : "order",
    })),
  );
  const customers = FACTS.map(
    (
      [city, state, since, seen, balance, expiring, prices, note],
      index,
    ): DeskCustomer => ({
      id: PEOPLE[index][0],
      email: PEOPLE[index][2],
      name: PEOPLE[index][1],
      phone: orders.some((item) => item.userId === PEOPLE[index][0])
        ? "11900000000"
        : null,
      city,
      state,
      createdAt: ago(since),
      lastSeenAt: ago(seen),
      isAdmin: false,
      note,
      piecePrices:
        index === 0
          ? exampleCollectorPieces().map((piece) => piece.priceBrl)
          : prices,
      coins: {
        balance,
        expiring,
        nextExpiryAt: expiring > 0 ? ago(-18) : null,
        earned: Math.round(balance * 1.9),
        spent: Math.round(balance * 0.9),
      },
    }),
  );
  const ledger: TonartAdminCoinEntry[] = exampleAccount().coinEntries.map(
    (entry) => ({
      ...entry,
      userId: "marina",
      userEmail: PEOPLE[0][2],
      reversesEntryId: null,
    }),
  );
  ledger.push(
    ...FACTS.flatMap(([, , , , balance], index): TonartAdminCoinEntry[] =>
      index === 0 || balance === 0
        ? []
        : [
            {
              id: `coin-${index}`,
              userId: PEOPLE[index][0],
              userEmail: PEOPLE[index][2],
              type: "admin_credit",
              delta: balance,
              reason: "Cashback de pedido",
              createdAt: ago(20 + index * 9),
              reversesEntryId: null,
            },
          ],
    ),
  );
  ledger.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return {
    orders,
    customers,
    pieces,
    ledger,
    pastSales: structuredClone(PAST),
    hidden: new Map<string, CatalogRow>(),
    names: new Map<string, string>(),
    featured: [] as CatalogRow[],
    nextId: 1,
  };
}
let state: ReturnType<typeof build> | null = null;
export const deskExample = () => (state ??= build());
