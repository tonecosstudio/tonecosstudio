import { expect, it } from "vitest";
import { exampleAccount } from "@/services/collector/account-example";
import { sortOrders } from "./order-status";

it("põe primeiro o pedido que espera o cliente, depois o mais perto de chegar", () => {
  expect(sortOrders(exampleAccount().orders).map((order) => order.id)).toEqual([
    "o2",
    "o4",
    "o1",
  ]);
});
