import { expect, it } from "vitest";
import { companyLine } from "./company";

it("só mostra a empresa quando os três dados existem", () => {
  const full = { legalName: "Loja Ltda", cnpj: "00", address: "Rua A, 1" };
  expect(companyLine(full)).toBe("Loja Ltda, CNPJ 00. Rua A, 1");
  expect(companyLine({ ...full, cnpj: "" })).toBeNull();
});
