import { describe, expect, it } from "vitest";
import {
  planFifoCoinSpend,
  simulateCoinLots,
  summarizeCoinLedger,
  summarizeCoinWallet,
} from "./coins-ledger";
import { CoinsTransactionType } from "@/types/coins";

describe("summarizeCoinLedger", () => {
  it("keeps refunds out of earned credits and subtracts them from spent coins", () => {
    const summary = summarizeCoinLedger([
      { amount: 1_000, transaction_type: CoinsTransactionType.PURCHASE },
      { amount: 500, transaction_type: CoinsTransactionType.SUBSCRIPTION_CREDIT },
      { amount: 100, transaction_type: CoinsTransactionType.ADMIN_ADJUSTMENT },
      { amount: -700, transaction_type: CoinsTransactionType.SPEND },
      { amount: 200, transaction_type: CoinsTransactionType.REFUND },
      { amount: -50, transaction_type: CoinsTransactionType.SPEND },
    ]);

    expect(summary).toEqual({
      totalEarned: 1_600,
      grossSpent: 750,
      totalRefunded: 200,
      totalSpent: 550,
      netBalance: 1_050,
    });
  });

  it("supports transactions already mapped to the public type field", () => {
    const summary = summarizeCoinLedger([
      { amount: 300, type: CoinsTransactionType.BONUS },
      { amount: -100, type: CoinsTransactionType.SPEND },
      { amount: 25, type: CoinsTransactionType.REFUND },
    ]);

    expect(summary.totalEarned).toBe(300);
    expect(summary.totalSpent).toBe(75);
    expect(summary.netBalance).toBe(225);
  });

  it("floors net spent at zero when refunds exceed spend", () => {
    const summary = summarizeCoinLedger([
      { amount: -50, transaction_type: CoinsTransactionType.SPEND },
      { amount: 100, transaction_type: CoinsTransactionType.REFUND },
    ]);

    expect(summary.grossSpent).toBe(50);
    expect(summary.totalRefunded).toBe(100);
    expect(summary.totalSpent).toBe(0);
  });
});

describe("Coin wallet validity and FIFO (mirror of the backend replay)", () => {
  it("expires an unconsumed bonus lot 12 months after its grant", () => {
    const entries = [
      {
        delta: 100,
        createdAt: "2026-01-15T00:00:00Z",
        expiresAt: "2027-01-15T00:00:00Z",
      },
    ];

    expect(summarizeCoinWallet(entries, "2026-06-01T00:00:00Z")).toMatchObject({
      balance: 100,
      totalExpired: 0,
      nextExpiryAt: "2027-01-15T00:00:00Z",
    });
    expect(summarizeCoinWallet(entries, "2027-01-16T00:00:00Z")).toMatchObject({
      balance: 0,
      totalExpired: 100,
      nextExpiryAt: null,
    });
  });

  it("never expires a purchased lot (no expiry stamp)", () => {
    const entries = [
      { delta: 80, createdAt: "2026-01-01T00:00:00Z", expiresAt: null },
    ];

    expect(summarizeCoinWallet(entries, "2031-01-01T00:00:00Z")).toMatchObject({
      balance: 80,
      totalExpired: 0,
      nextExpiryAt: null,
    });
  });

  it("spends the oldest lot first, so a later expiry finds nothing left", () => {
    const entries = [
      {
        delta: 100,
        createdAt: "2026-01-01T00:00:00Z",
        expiresAt: "2026-07-01T00:00:00Z",
      },
      { delta: 100, createdAt: "2026-02-01T00:00:00Z", expiresAt: null },
      { delta: -150, createdAt: "2026-03-01T00:00:00Z" },
    ];

    expect(simulateCoinLots(entries, "2026-03-02T00:00:00Z")).toEqual([
      {
        creditedAt: "2026-02-01T00:00:00Z",
        expiresAt: null,
        remaining: 50,
      },
    ]);
    expect(summarizeCoinWallet(entries, "2026-08-01T00:00:00Z")).toMatchObject({
      balance: 50,
      totalExpired: 0,
    });
  });

  it("never lets a debit spend a lot that had already lapsed", () => {
    const entries = [
      {
        delta: 100,
        createdAt: "2026-01-01T00:00:00Z",
        expiresAt: "2026-06-01T00:00:00Z",
      },
      { delta: 100, createdAt: "2026-02-01T00:00:00Z", expiresAt: null },
      { delta: -100, createdAt: "2026-07-01T00:00:00Z" },
    ];

    expect(summarizeCoinWallet(entries, "2026-07-02T00:00:00Z")).toMatchObject({
      balance: 0,
      totalExpired: 100,
    });
  });

  it("keeps the identity balance = earned - spent - expired", () => {
    const entries = [
      {
        delta: 100,
        createdAt: "2026-01-01T00:00:00Z",
        expiresAt: "2027-01-01T00:00:00Z",
      },
      { delta: 100, createdAt: "2026-01-02T00:00:00Z", expiresAt: null },
      { delta: -50, createdAt: "2026-06-01T00:00:00Z" },
    ];

    const summary = summarizeCoinWallet(entries, "2027-06-01T00:00:00Z");
    expect(summary.balance).toBe(100);
    expect(summary.totalExpired).toBe(50);
    expect(summary.nextExpiryAt).toBeNull();
  });

  it("plans a FIFO spend over the oldest unexpired lots and reports the gap", () => {
    const entries = [
      {
        delta: 60,
        createdAt: "2026-01-01T00:00:00Z",
        expiresAt: "2027-01-01T00:00:00Z",
      },
      { delta: 60, createdAt: "2026-02-01T00:00:00Z", expiresAt: null },
    ];

    expect(planFifoCoinSpend(entries, 100, "2026-06-01T00:00:00Z")).toEqual({
      allocations: [
        {
          creditedAt: "2026-01-01T00:00:00Z",
          expiresAt: "2027-01-01T00:00:00Z",
          amount: 60,
        },
        { creditedAt: "2026-02-01T00:00:00Z", expiresAt: null, amount: 40 },
      ],
      covered: 100,
      missing: 0,
    });
    expect(planFifoCoinSpend(entries, 200, "2026-06-01T00:00:00Z")).toMatchObject({
      covered: 120,
      missing: 80,
    });
    expect(
      planFifoCoinSpend(entries, 50, "2027-02-01T00:00:00Z").allocations,
    ).toEqual([
      { creditedAt: "2026-02-01T00:00:00Z", expiresAt: null, amount: 50 },
    ]);
  });
});
