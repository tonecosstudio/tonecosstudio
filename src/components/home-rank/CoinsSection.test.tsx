import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { CoinsSection } from "./CoinsSection";

const show = (cashback: number) =>
  render(
    <MemoryRouter>
      <CoinsSection
        rank="E"
        rules={{
          cashbackBasePercent: cashback,
          cashbackCollectorPercent: cashback,
          cashbackLegendPercent: cashback,
          usageCapPercent: 40,
          planBonusPerPiece: 10,
        }}
      />
    </MemoryRouter>,
  ).container.textContent;

it("com cashback em 0%, não promete desconto em pedido avulso", () => {
  const text = show(0);
  expect(text).toContain("Pedidos avulsos não dão nem aceitam Coins");
  expect(text).toContain("120 Coins");
  expect(text).not.toMatch(/40%|R\$ 1|cashback/i);
});

it("volta a mostrar as regras dos pedidos quando há cashback", () => {
  expect(show(5)).toContain("Pague até 40% da próxima peça com Coins.");
  expect(screen.getByLabelText(/Valor da peça/)).toBeInTheDocument();
});
