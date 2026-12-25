import { describe, expect, it } from "vitest";
import {
  addMonths,
  buildSchedule,
  collectionOffers,
  firstMonth,
  joinDeadline,
  slugify,
  spreadMonths,
} from "./collection-calendar";

const items = ["2027-02", "2027-03", "2027-04", "2027-05"].map(
  (month, index) => ({ id: `i${index + 1}`, position: index + 1, month }),
);
const read = (schedule: ReturnType<typeof buildSchedule>) =>
  schedule.map(({ item, month }) => `${item.id} ${month}`);

describe("calendário da coleção", () => {
  it("vira o ano e espaça os meses", () => {
    expect(addMonths("2026-11", 3)).toBe("2027-02");
    expect(spreadMonths("2026-11", 3, 2)).toEqual([
      "2026-11",
      "2027-01",
      "2027-03",
    ]);
  });
  it("respeita o dia limite e o lançamento", () => {
    const open = { cutoffDay: 10, launchMonth: "2026-01" };
    expect(firstMonth(open, new Date(2026, 11, 10))).toBe("2027-01");
    expect(firstMonth(open, new Date(2026, 11, 11))).toBe("2027-02");
    expect(joinDeadline(open, new Date(2026, 11, 11))).toEqual(
      new Date(2027, 0, 10),
    );
    expect(
      firstMonth({ ...open, launchMonth: "2027-06" }, new Date(2026, 11, 1)),
    ).toBe("2027-06");
  });
  it("quem entra no começo segue o calendário", () => {
    expect(read(buildSchedule(items, "2027-02", 3))).toEqual([
      "i1 2027-02",
      "i2 2027-03",
      "i3 2027-04",
    ]);
  });
  it("quem entra depois recebe no fim os que já saíram", () => {
    expect(read(buildSchedule(items, "2027-04", 4))).toEqual([
      "i3 2027-04",
      "i4 2027-05",
      "i1 2027-06",
      "i2 2027-07",
    ]);
  });
  it("pula peça que o cliente já tem e aceita mês indefinido", () => {
    expect(read(buildSchedule(items, "2027-02", 2, new Set(["i1"])))).toEqual([
      "i2 2027-03",
      "i3 2027-04",
    ]);
    const open = items.map((item) => ({ ...item, month: null }));
    expect(read(buildSchedule(open, "2027-02", 2))).toEqual([
      "i1 2027-02",
      "i2 2027-03",
    ]);
  });
  it("nunca põe duas peças no mesmo mês", () => {
    const same = items.map((item) => ({ ...item, month: "2027-02" }));
    expect(
      new Set(buildSchedule(same, "2027-02", 4).map((entry) => entry.month))
        .size,
    ).toBe(4);
  });
  it("oferece só planos que cabem e usa o preço da coleção", () => {
    const general = [
      { pieces: 1, price: 300 },
      { pieces: 3, price: 750 },
      { pieces: 12, price: 2400 },
    ];
    expect(
      collectionOffers(
        { prices: null, items: items as never },
        general,
        10,
      ).map((plan) => plan.pieces),
    ).toEqual([1, 3]);
    expect(
      collectionOffers(
        { prices: { "4": 900 }, items: items as never },
        general,
        10,
      ),
    ).toEqual([{ pieces: 4, price: 900, bonusCoins: 40 }]);
  });
  it("gera endereço limpo", () =>
    expect(slugify("  Noites de Gotham: Edição 1! ")).toBe(
      "noites-de-gotham-edicao-1",
    ));
});
