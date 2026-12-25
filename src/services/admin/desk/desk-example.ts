import type { TonartAdminDirectoryProfile } from "@/services/admin/overview/tonart-admin-profiles-service";
import type { TonartAdminCoinEntry } from "@/services/admin/overview/tonart-admin-workspace-service";
import { exampleAccount } from "@/services/collector/account-example";
import type { CatalogRow } from "./catalog-desk-service";
import type { DeskOrder } from "./order-lanes";

/** Dados fictícios do painel no ambiente local. Só no build de desenvolvimento. */
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const PEOPLE = [
  ["marina", "Marina Oliveira", "marina.oliveira@tonart.local"],
  ["rafael", "Rafael Souza", "rafael.souza@tonart.local"],
  ["bia", "Beatriz Lima", "bia.lima@tonart.local"],
  ["caio", "Caio Mendes", "caio.mendes@tonart.local"],
] as const;

function order(id: string, person: number, title: string, days: number, data: Partial<DeskOrder>): DeskOrder {
  return {
    id,
    userId: PEOPLE[person][0],
    customerName: PEOPLE[person][1],
    customerEmail: PEOPLE[person][2],
    whatsapp: "11900000000",
    postalCode: "01401000",
    createdAt: ago(days),
    status: "answered",
    title,
    items: [{ slug: title.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-"), name: title, quantity: 1 }],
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
  const fromAccount = (id: string, days: number, data: Partial<DeskOrder> = {}) => {
    const item = mine.get(id)!;
    return order(id, 0, item.modelSummary, days, {
      total: item.quotedAmount,
      deposit: item.depositAmount,
      remaining: item.quotedAmount === null || item.depositAmount === null ? null : item.quotedAmount - item.depositAmount,
      paymentStatus: item.paymentStatus,
      stage: item.currentStage,
      trackingCode: item.trackingCode,
      trackingCarrier: item.trackingCarrier,
      ...data,
    });
  };
  const orders = [
    order("p1", 1, "Roronoa Zoro 3 Diorama", 0.2, { status: "pending", paymentStatus: null, notes: "Dá para fazer com o efeito das espadas em verde transparente?" }),
    order("p2", 2, "DigiDestined Diorama", 1.4, { status: "pending", paymentStatus: null, scale: "a definir", items: [{ slug: "digidestined-diorama", name: "DigiDestined Diorama", quantity: 2 }] }),
    fromAccount("o2", 3),
    order("p3", 3, "Johnny Silverhand", 4, { total: 640, deposit: 100, remaining: 540, paymentStatus: "under_review", voucher: { type: "deposit", path: "exemplo" }, chargeSent: true }),
    fromAccount("o1", 41),
    order("p4", 1, "Bane", 26, { total: 520, deposit: 100, remaining: 420, paymentStatus: "deposit_paid", stage: "printing" }),
    order("p5", 2, "Bane e Batman", 58, { total: 980, deposit: 100, remaining: 880, paymentStatus: "deposit_paid", stage: "packaging", readyForFinal: true }),
    fromAccount("o4", 74),
  ];
  const profiles: TonartAdminDirectoryProfile[] = PEOPLE.map(([id, fullName, email], index) => ({
    id,
    email,
    fullName,
    phone: "11900000000",
    whatsapp: "11900000000",
    cpf: null,
    profileCompletion: [100, 80, 60, 40][index],
    isAdmin: false,
    createdAt: ago(200 - index * 45),
  }));
  const ledger: TonartAdminCoinEntry[] = exampleAccount().coinEntries.map((entry) => ({
    ...entry,
    userId: "marina",
    userEmail: PEOPLE[0][2],
    reversesEntryId: null,
  }));
  return { orders, profiles, ledger, hidden: new Map<string, CatalogRow>(), names: new Map<string, string>(), featured: [] as CatalogRow[], nextId: 1 };
}
let state: ReturnType<typeof build> | null = null;
export const deskExample = () => (state ??= build());
