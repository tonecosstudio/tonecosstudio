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
    // mesmo princípio vigiado pelo NovaHome.test.tsx.
    for (const item of LANDING_MARQUEE_ITEMS) {
      expect(screen.getAllByText(item)).toHaveLength(2);
    }
  });
});
