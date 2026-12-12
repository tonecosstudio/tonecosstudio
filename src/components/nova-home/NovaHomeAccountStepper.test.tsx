import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NovaHomeAccountStepper } from "./NovaHomeAccountStepper";

describe("NovaHomeAccountStepper", () => {
  it("renders the canonical production stages with the current one marked", () => {
    render(<NovaHomeAccountStepper currentStage="painting" />);
    expect(screen.getByText("Preparação do Modelo")).toBeInTheDocument();
    expect(screen.getByText("Em Impressão 3D")).toBeInTheDocument();
    expect(screen.getByText("Limpeza e Preparação")).toBeInTheDocument();
    expect(screen.getByText("Pintura Artesanal")).toBeInTheDocument();
    expect(screen.getByText("Controle de Qualidade")).toBeInTheDocument();
    expect(screen.getByText("Embalagem")).toBeInTheDocument();
    expect(screen.getByText("Pronto para Envio")).toBeInTheDocument();
    expect(screen.getByText("Enviado")).toBeInTheDocument();
    expect(screen.getByText("Entregue")).toBeInTheDocument();
    expect(
      screen.getByText("Etapa atual — em produção na bancada"),
    ).toBeInTheDocument();
    // 3 completed stages before painting (model_preparation, printing, post_processing).
    expect(screen.getAllByText("✓")).toHaveLength(3);
  });

  it("marks nothing completed when the first stage is current", () => {
    render(<NovaHomeAccountStepper currentStage="model_preparation" />);
    expect(screen.queryByText("✓")).not.toBeInTheDocument();
    expect(
      screen.getByText("Etapa atual — em produção na bancada"),
    ).toBeInTheDocument();
  });
});
