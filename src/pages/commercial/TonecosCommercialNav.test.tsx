import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import TonecosCommercialNav from "./TonecosCommercialNav";

describe("topo das ferramentas do admin", () => {
  it("leva ao painel e à loja e marca só a página aberta", () => {
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <TonecosCommercialNav />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Painel" })).toHaveAttribute(
      "href",
      "/painel",
    );
    expect(screen.getByRole("link", { name: "Ver a loja" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "Ferramentas" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Painel" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});
