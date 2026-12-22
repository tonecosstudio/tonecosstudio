import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LANDING_MARQUEE_ITEMS, LandingMarquee } from "./LandingMarquee";

describe("LandingMarquee", () => {
  it("renders the six items approved by the owner, duplicated for the loop", () => {
    render(<LandingMarquee />);
    // Decisão do dono (21/12/2026): os 6 itens literais da NovaHome foram
    // mantidos, incluindo "★ Ganhe TONART Coins".
    expect(LANDING_MARQUEE_ITEMS).toHaveLength(6);
    // A track duplica a lista (2x) para fechar o loop da animação — o
    // mesmo princípio vigiado pelo NovaHome.test.tsx. A terceira
    // ocorrência de cada item é a lista acessível sr-only ao lado da
    // faixa decorativa (auditoria UI/UX item 9, leva 2): 2 da track + 1
    // da lista = 3 por item.
    for (const item of LANDING_MARQUEE_ITEMS) {
      expect(screen.getAllByText(item)).toHaveLength(3);
    }
  });
});
