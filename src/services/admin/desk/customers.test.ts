import { describe, expect, it } from "vitest";
import { DEFAULT_RANK_POINTS } from "@/services/collector/rank-points";
import {
  customersSheet,
  findCustomers,
  sortCustomers,
  viewCustomers,
  type DeskCustomer,
} from "./customers";
import type { DeskDelivery } from "./collections-desk-service";
import type { DeskOrder } from "./order-lanes";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const daysAgo = (days: number) =>
  new Date(NOW - days * 86_400_000).toISOString();
const customer = (
  id: string,
  more: Partial<DeskCustomer> = {},
): DeskCustomer => ({
  id,
  email: `${id}@teste.local`,
  name: id,
  phone: null,
  city: null,
  state: null,
  createdAt: daysAgo(400),
  lastSeenAt: null,
  isAdmin: false,
  note: null,
  piecePrices: [],
  coins: { balance: 0, expiring: 0, nextExpiryAt: null, earned: 0, spent: 0 },
  ...more,
});
const order = (userId: string, more: Partial<DeskOrder>): DeskOrder =>
  ({
    id: `pedido-${userId}`,
    userId,
    createdAt: daysAgo(3),
    total: 300,
    coinsUsed: 0,
    isPreorder: false,
    status: "answered",
    paymentStatus: "pending",
    chargeSent: true,
    items: [],
    title: "Peça",
    customerName: null,
    customerEmail: "",
    trackingCode: null,
    ...more,
  }) as DeskOrder;
const view = (
  customers: DeskCustomer[],
  orders: DeskOrder[] = [],
  deliveries: DeskDelivery[] = [],
) => viewCustomers(customers, orders, DEFAULT_RANK_POINTS, deliveries, NOW);

describe("clientes do painel", () => {
  it("dá a cada cliente a situação que mais pede ação", () => {
    const status = (
      more: Partial<DeskOrder> | null,
      extra: Partial<DeskCustomer> = {},
    ) =>
      view([customer("ana", extra)], more ? [order("ana", more)] : [])[0]
        .status;
    expect(status(null)).toBe("new");
    expect(status({ status: "pending", total: null })).toBe("waiting");
    expect(status({ chargeSent: false })).toBe("waiting");
    expect(status({})).toBe("paying");
    expect(status(null, { piecePrices: [300], lastSeenAt: daysAgo(10) })).toBe(
      "done",
    );
    expect(status(null, { piecePrices: [300], lastSeenAt: daysAgo(200) })).toBe(
      "quiet",
    );
  });

  it("conta a assinatura de coleção no que o cliente pagou e deve", () => {
    const plan = (paid: boolean) =>
      [1, 2].map(
        (number) =>
          ({
            id: `e${number}`,
            subscriptionId: "s",
            userId: "ana",
            month: `2027-0${number}`,
            number,
            pieces: 2,
            total: 500,
            mode: "monthly",
            status: "scheduled",
            paid: paid || number === 2,
          }) as DeskDelivery,
      );
    expect(view([customer("ana")], [], plan(false))[0]).toMatchObject({
      status: "paying",
      paid: 250,
      owed: 250,
    });
    expect(view([customer("ana")], [], plan(true))[0]).toMatchObject({
      status: "making",
      paid: 500,
      owed: 0,
    });
  });

  it("não inventa rank nem Coins quando o banco ainda não informa", () => {
    const [item] = view([customer("ana", { piecePrices: null, coins: null })]);
    expect(item.rank).toBeNull();
    expect(item.pieces).toBeNull();
    expect(
      findCustomers([item], {
        search: "",
        status: null,
        rank: null,
        coins: "none",
      }),
    ).toEqual([]);
  });

  it("busca sem acento, por telefone, e junta com os filtros", () => {
    const views = view([
      customer("a", {
        name: "José Conceição",
        phone: "(11) 98888-1234",
        coins: {
          balance: 50,
          expiring: 20,
          nextExpiryAt: null,
          earned: 50,
          spent: 0,
        },
      }),
      customer("b", { name: "Maria" }),
    ]);
    const found = (
      search: string,
      coins: "any" | "with" | "expiring" | "none" = "any",
    ) =>
      findCustomers(views, { search, status: null, rank: null, coins }).map(
        (item) => item.customer.id,
      );
    expect(found("conceicao jose")).toEqual(["a"]);
    expect(found("8888-1234")).toEqual(["a"]);
    expect(found("", "with")).toEqual(["a"]);
    expect(found("", "expiring")).toEqual(["a"]);
    expect(found("", "none")).toEqual(["b"]);
    expect(found("maria", "with")).toEqual([]);
  });

  it("põe quem precisa de ação primeiro", () => {
    const views = view(
      [customer("novo"), customer("pagando"), customer("espera")],
      [order("pagando", {}), order("espera", { chargeSent: false })],
    );
    expect(
      sortCustomers(views, "status").map((item) => item.customer.id),
    ).toEqual(["espera", "pagando", "novo"]);
  });

  it("não deixa um nome virar fórmula na planilha", () => {
    const sheet = customersSheet(
      view([customer("x", { name: '=HYPERLINK("mal")' })]),
    );
    expect(sheet).toContain(`"'=HYPERLINK(""mal"")"`);
    expect(sheet.split("\r\n")).toHaveLength(2);
  });
});
