import { describe, expect, it } from "vitest";
import {
  applyBasisPointDiscountCents,
  bonusForConfirmedShipment,
  calculateCoinPayment,
  canChangeScheduledModel,
  decimalToHundredths,
  getDeliveryMonthOffsets,
  priceEligibleExtra,
} from "./tonart-commerce-rules";

describe("TONART collection and Coins commercial rules", () => {
  it("parses BRL and Coin hundredths without floating point drift", () => {
    expect(decimalToHundredths("237.50")).toBe(23_750);
    expect(decimalToHundredths(30.5)).toBe(3_050);
    expect(() => decimalToHundredths("30.555")).toThrow("tonart_amount_invalid");
  });

  

  

  

  

  

  

  

  

  

  it("allows a model change through the exact configured cutoff and closes it after production starts", () => {
    const now = new Date(2026, 10, 15, 12);
    const shipping = new Date(2026, 11, 15, 12);
    expect(
      canChangeScheduledModel({ now, plannedShippingAt: shipping, cutoffDays: 30, status: "scheduled" }),
    ).toBe(true);
    expect(
      canChangeScheduledModel({
        now: new Date("2026-11-16T03:00:00.000Z"),
        plannedShippingAt: shipping,
        cutoffDays: 30,
        status: "scheduled",
      }),
    ).toBe(false);
    expect(
      canChangeScheduledModel({
        now: new Date("2026-11-16T02:30:00.000Z"),
        plannedShippingAt: shipping,
        cutoffDays: 30,
        status: "scheduled",
      }),
    ).toBe(true);
    expect(
      canChangeScheduledModel({
        now: new Date("2026-11-16T03:00:00.000Z"),
        plannedShippingAt: shipping,
        cutoffDays: 30,
        status: "scheduled",
      }),
    ).toBe(false);
    expect(
      canChangeScheduledModel({ now, plannedShippingAt: shipping, cutoffDays: 30, status: "in_production" }),
    ).toBe(false);
    expect(
      canChangeScheduledModel({
        now: new Date("2026-11-16T02:59:59.999Z"),
        plannedShippingAt: shipping,
        cutoffDays: 30,
        status: "scheduled",
      }),
    ).toBe(true);
    expect(
      canChangeScheduledModel({
        now: new Date("2026-11-16T03:00:00.000Z"),
        plannedShippingAt: shipping,
        cutoffDays: 30,
        status: "scheduled",
      }),
    ).toBe(false);
    expect(() => canChangeScheduledModel({ now, plannedShippingAt: shipping, cutoffDays: 0, status: "scheduled" }))
      .toThrow("tonart_delivery_cutoff_invalid");
  });
});
