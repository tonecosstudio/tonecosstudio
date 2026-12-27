import { describe, expect, it } from "vitest";
import {
  findPastSales,
  greetingName,
  pastMessage,
  readPastSalesFile,
  viewPastSales,
  type PastCustomer,
  type PastOrder,
} from "./past-sales";

const customer = (id: string, name: string, problem = false): PastCustomer => ({
  id,
  name,
  instagram: null,
  city: null,
  problem,
  note: null,
});
const order = (
  number: number,
  customerId: string,
  extra: Partial<PastOrder> = {},
): PastOrder => ({
  number,
  customerId,
  piece: "Batman",
  scale: null,
  pieces: 1,
  amount: 100,
  orderedOn: null,
  status: "delivered",
  note: null,
  ...extra,
});
const views = viewPastSales({
  customers: [
    customer("a", "Ana"),
    customer("b", "Beto", true),
    customer("c", "Caio"),
  ],
  orders: [
    order(1, "a", { orderedOn: "2023-01-10", status: "paid", amount: 300 }),
    order(2, "a", { orderedOn: "2024-05-01", status: "cancelled" }),
    order(3, "a", { amount: null }),
    order(4, "b", { orderedOn: "2025-02-02", piece: "Goku Preto" }),
  ],
});

describe("vendas antigas", () => {
  it("soma sem cancelado e conta o que está sem valor", () => {
    expect(views[0]).toMatchObject({
      total: 300,
      unpriced: 1,
      lastOrderOn: "2024-05-01",
    });
    expect([...views[0].groups].sort()).toEqual([
      "cancelled",
      "delivered",
      "to_deliver",
    ]);
  });
  it("filtra por reclamação, peça sem acento e número", () => {
    const names = (search: string, group: "problem" | null = null) =>
      findPastSales(views, search, group, "name").map((v) => v.customer.name);
    expect(names("", "problem")).toEqual(["Beto"]);
    expect(names("goku")).toEqual(["Beto"]);
    expect(names("4")).toContain("Beto");
  });
  it("deixa quem não tem data no fim nas duas ordens", () => {
    const names = (sort: "newest" | "oldest") =>
      findPastSales(views, "", null, sort).map((v) => v.customer.name);
    expect(names("newest")).toEqual(["Beto", "Ana", "Caio"]);
    expect(names("oldest")).toEqual(["Ana", "Beto", "Caio"]);
  });
  it("recusa arquivo errado e pedido sem cliente", () => {
    expect(() => readPastSalesFile("x")).toThrow("Confira: ");
    expect(() => readPastSalesFile("null")).toThrow("Confira: ");
    const file = {
      format: "tonart-vendas-antigas",
      customers: [{ name: "Ana" }],
      orders: [{ number: 9, customer: "Zeca", status: "paid" }],
    };
    expect(() => readPastSalesFile(JSON.stringify(file))).toThrow("pedido 9");
    file.orders[0].customer = "Ana";
    expect(readPastSalesFile(JSON.stringify(file)).orders).toHaveLength(1);
  });
  it("cumprimenta só quando há um nome de verdade", () => {
    expect(greetingName("Dra. Alessandra de Castro")).toBe("Alessandra");
    expect(greetingName("𝒥𝒽𝑜𝓃𝓎")).toBe("Jhony");
    expect(greetingName("m4ster_comm4nder")).toBe("");
    expect(greetingName("Sem nome no Instagram (final 3683)")).toBe("");
  });
  it("monta a mensagem pelo que está aberto e cala quando não há nada", () => {
    expect(pastMessage(views[0])).toContain(
      "o seu (Batman) ainda aparece em aberto",
    );
    expect(pastMessage(views[1])).toContain("quero resolver o seu com você");
    expect(pastMessage(views[2])).toBeNull();
  });
});
