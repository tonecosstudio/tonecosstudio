import { describe, expect, it } from "vitest";
import {
  getExampleAccount,
  parseExampleAccountManifest,
} from "./tonart-account-example";

const valid = {
  version: 1,
  status: "EXEMPLO — DADOS FICTÍCIOS",
  profile: { piecesReceived: 11, coinsBalance: 164 },
  orders: [
    {
      id: "exemplo-zoro",
      character: "Zoro",
      status: "em_producao",
      currentStage: "painting",
      image: "/nova-home/conta-producao.webp",
      imageAlt: "Foto da bancada de produção — exemplo",
    },
  ],
  akatsuki: {
    ownedCount: 4,
    total: 12,
    image: "/nova-home/conta-colecao.webp",
    imageAlt: "Coleção Akatsuki — exemplo",
  },
  coins: { balance: 164, statement: [] },
};

describe("tonart-account-example", () => {
  it("parses the versioned example manifest", () => {
    const account = getExampleAccount();
    expect(account.profile.piecesReceived).toBe(11);
    expect(account.profile.coinsBalance).toBe(164);
    expect(account.orders[0]?.character).toBe("Zoro");
    expect(account.orders[0]?.currentStage).toBe("painting");
    expect(account.akatsuki.ownedCount).toBe(4);
    expect(account.akatsuki.total).toBe(12);
    expect(account.coins.balance).toBe(164);
    expect(account.coins.statement).toEqual([]);
  });

  it("accepts a valid manifest through the parser", () => {
    expect(parseExampleAccountManifest(valid).orders).toHaveLength(1);
  });

  it("rejects a wrong version", () => {
    expect(() => parseExampleAccountManifest({ ...valid, version: 2 })).toThrow(
      "version",
    );
  });

  it("rejects a coins balance different from the profile balance", () => {
    expect(() =>
      parseExampleAccountManifest({
        ...valid,
        coins: { balance: 100, statement: [] },
      }),
    ).toThrow("coins.balance");
  });

  it("rejects a current stage outside the production stepper", () => {
    expect(() =>
      parseExampleAccountManifest({
        ...valid,
        orders: [{ ...valid.orders[0], currentStage: "delivered" }],
      }),
    ).not.toThrow();
    expect(() =>
      parseExampleAccountManifest({
        ...valid,
        orders: [{ ...valid.orders[0], currentStage: "awaiting_payment" }],
      }),
    ).toThrow("currentStage");
  });

  it("rejects more owned pieces than the collection total", () => {
    expect(() =>
      parseExampleAccountManifest({
        ...valid,
        akatsuki: { ...valid.akatsuki, ownedCount: 13 },
      }),
    ).toThrow("ownedCount");
    expect(() =>
      parseExampleAccountManifest({
        ...valid,
        akatsuki: { ...valid.akatsuki, total: 10, ownedCount: 11 },
      }),
    ).toThrow("akatsuki.ownedCount");
  });
});
