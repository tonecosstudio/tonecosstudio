import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NovaHomeLevels } from "./NovaHomeLevels";

const rules = {
  cashbackBasePercent: 5,
  cashbackCollectorPercent: 7,
  cashbackLegendPercent: 8,
  usageCapPercent: 40,
  planBonusPerPiece: 10,
};

describe("NovaHomeLevels", () => {
  it("shows the six levels with cashback and extras", () => {
    render(<NovaHomeLevels rules={rules} source="supabase" />);
    for (const name of [
      "Entusiasta",
      "Colecionador",
      "Guardião",
      "Lenda",
      "Mestre",
      "Imortal",
    ]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
    expect(screen.getByText(/Cashback de 5% por pedido/)).toBeInTheDocument();
    expect(screen.getAllByText(/Cashback de 7% por pedido/)).toHaveLength(2);
    expect(screen.getAllByText(/Cashback de 8% por pedido/)).toHaveLength(3);
    expect(screen.getByText(/Voto nas próximas coleções/)).toBeInTheDocument();
    expect(
      screen.getByText(/Desconto em extras e frete grátis/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Brinde exclusivo do nível/)).toBeInTheDocument();
    expect(screen.getByText("LV 1")).toBeInTheDocument();
    expect(screen.getByText("LV 6")).toBeInTheDocument();
    expect(screen.getByText("1 peça")).toBeInTheDocument();
    expect(screen.getByText("36 peças")).toBeInTheDocument();
  });

  it("highlights the level matching the pieces received", () => {
    const { container } = render(
      <NovaHomeLevels rules={rules} source="supabase" activePieces={6} />,
    );
    const active = container.querySelector('[class*="0_0_18px_rgba"]');
    expect(active).not.toBeNull();
    expect(active?.textContent).toContain("Guardião");
  });

  it("shows an updating message without rules", () => {
    render(<NovaHomeLevels />);
    expect(screen.getByText(/Níveis em atualização/)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Entusiasta" }),
    ).not.toBeInTheDocument();
  });

  it("warns when the rules come from the local fallback", () => {
    render(<NovaHomeLevels rules={rules} source="local-fallback" />);
    expect(
      screen.getByText(/Fonte temporária: valores locais/),
    ).toBeInTheDocument();
  });
});
