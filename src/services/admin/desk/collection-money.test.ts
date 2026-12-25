import { describe, expect, it } from "vitest";
import { collectionMoney } from "./collection-money";
import type { DeskDelivery } from "./collections-desk-service";

const NOW = new Date("2027-04-15T12:00:00Z");
const plan = (
  id: string,
  mode: "monthly" | "full",
  paid: number,
): DeskDelivery[] =>
  ["2027-04", "2027-05", "2027-06"].map(
    (month, index) =>
      ({
        id: `${id}-${index}`,
        subscriptionId: id,
        month,
        number: index + 1,
        pieces: 3,
        total: 750,
        mode,
        paid: index < paid,
        status: "scheduled",
        userId: id,
      }) as DeskDelivery,
  );

describe("dinheiro das coleções", () => {
  it("cobra só as parcelas que saem até o mês que vem", () => {
    expect(collectionMoney(plan("a", "monthly", 1), NOW)).toEqual({
      received: 250,
      payers: 1,
      owed: 500,
      due: { subscriptions: 1, amount: 250 },
    });
  });

  it("cobra o plano inteiro quando o pagamento é único", () => {
    expect(collectionMoney(plan("b", "full", 0), NOW)).toEqual({
      received: 0,
      payers: 0,
      owed: 750,
      due: { subscriptions: 1, amount: 750 },
    });
  });

  it("soma assinaturas diferentes sem misturar", () => {
    const money = collectionMoney(
      [...plan("a", "monthly", 3), ...plan("b", "full", 3)],
      NOW,
    );
    expect(money).toEqual({
      received: 1500,
      payers: 2,
      owed: 0,
      due: { subscriptions: 0, amount: 0 },
    });
  });
});
