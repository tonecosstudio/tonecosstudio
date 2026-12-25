import { describe, expect, it } from "vitest";
import {
  CARD_PRESETS,
  cardOptions,
  cardRulesProblem,
  parseCardRules,
} from "./card-price";

const rules = {
  visible: true,
  fixed: 0,
  rates: { 10: 19.91, 1: 4.98, 6: 14.94 },
};

describe("preço no cartão", () => {
  it("a Tonart nunca recebe menos que o Pix e a parcela fecha com o total", () => {
    for (const price of [1, 49.9, 300, 750, 1350, 2400, 9999.99])
      for (const preset of CARD_PRESETS)
        for (const option of cardOptions(price, { ...preset, visible: true })) {
          expect(option.net).toBeGreaterThanOrEqual(price);
          expect(option.net - price).toBeLessThan(0.13);
          expect(
            Math.round(option.installment * option.installments * 100),
          ).toBe(Math.round(option.total * 100));
        }
  });
  it("calcula uma peça de R$ 300", () => {
    const [one, six, ten] = cardOptions(300, rules);
    expect(one).toMatchObject({ installments: 1, total: 315.73, net: 300.01 });
    expect(six).toMatchObject({
      installments: 6,
      installment: 58.79,
      total: 352.74,
    });
    expect(ten).toMatchObject({
      installments: 10,
      installment: 37.46,
      total: 374.6,
    });
  });
  it("se a loja paga a taxa, o cliente paga o mesmo do Pix", () => {
    expect(cardOptions(300, rules, "store")[2]).toMatchObject({
      installment: 30,
      total: 300,
      fee: 59.73,
      net: 240.27,
    });
  });
  it("sem preço não há opção", () => expect(cardOptions(0, rules)).toEqual([]));
});

describe("regra gravada", () => {
  it("lê o que foi gravado", () =>
    expect(parseCardRules(JSON.stringify(rules))).toEqual(rules));
  it("regra ausente, quebrada ou absurda não aparece no site", () => {
    for (const raw of [
      null,
      "",
      "{",
      "[]",
      '{"visible":true,"fixed":0,"rates":{}}',
      '{"visible":true,"fixed":0,"rates":{"6":95}}',
      '{"visible":true,"fixed":0,"rates":{"40":5}}',
      '{"visible":true,"fixed":0,"rates":{"6":"5"}}',
    ])
      expect(parseCardRules(raw)).toBeNull();
  });
  it("explica o problema para o admin", () =>
    expect(cardRulesProblem({ visible: true, fixed: 0, rates: {} })).toMatch(
      /pelo menos uma taxa/,
    ));
});
