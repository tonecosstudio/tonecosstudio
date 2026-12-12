import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { HomeUniverses } from "./HomeUniverses";

describe("HomeUniverses", () => {
  it("links the ninja universe to the Akatsuki collection on the page", () => {
    render(
      <MemoryRouter>
        <HomeUniverses />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /Anime e mangá/ })).toHaveAttribute(
      "href",
      "#colecao-akatsuki",
    );
    expect(
      screen.getByRole("link", { name: /Games e fantasia/ }),
    ).toHaveAttribute("href", "/universo");
    expect(
      screen.getByRole("link", { name: /Ver todos os modelos/ }),
    ).toHaveAttribute("href", "/modelos");
  });
});
