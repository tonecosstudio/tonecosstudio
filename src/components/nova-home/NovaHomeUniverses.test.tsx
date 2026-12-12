import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NovaHomeUniverses } from "./NovaHomeUniverses";

describe("NovaHomeUniverses", () => {
  it("shows the two universe cards with pixel art images", () => {
    render(<NovaHomeUniverses />);
    expect(
      screen.getByRole("heading", { name: "Anime & mangá" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Games & fantasia" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /estatueta de ninja de manto preto/ }),
    ).toHaveAttribute("src", "/nova-home/ninja.webp");
    expect(
      screen.getByRole("img", { name: /estatueta de guerreiro de pedra/ }),
    ).toHaveAttribute("src", "/nova-home/warrior.webp");
    expect(screen.getByText("Akatsuki")).toBeInTheDocument();
    expect(screen.getByText("RPG")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ver a coleção Akatsuki" }),
    ).toHaveAttribute("href", "#colecoes");
    expect(
      screen.getByRole("link", { name: "Escolher um personagem" }),
    ).toHaveAttribute("href", "#personagens");
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });
});
