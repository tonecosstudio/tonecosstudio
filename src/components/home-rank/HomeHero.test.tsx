import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_COLLECTOR_SETTINGS } from "@/services/collector/collector-settings-service";
import { HomeHero } from "./HomeHero";

afterEach(cleanup);

it("mostra os seis ranks e deixa montar a estante", () => {
  const onRank = vi.fn();
  const onPieces = vi.fn();
  render(
    <MemoryRouter>
      <HomeHero
        rank="S"
        pieces={36}
        points={14400}
        price={300}
        pointsRules={DEFAULT_COLLECTOR_SETTINGS.points}
        onPieces={onPieces}
        onPrice={vi.fn()}
        onRank={onRank}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "Seu herói saiu da tela",
  );
  // O rank da frente é o próprio card; os outros cinco são botões do leque.
  expect(
    screen.getAllByRole("button", { name: /ver este rank$/ }),
  ).toHaveLength(5);
  fireEvent.click(
    screen.getByRole("button", { name: "A Mestre, ver este rank" }),
  );
  expect(onRank).toHaveBeenCalledWith("A");
  fireEvent.change(screen.getByRole("slider"), { target: { value: "10" } });
  expect(onPieces).toHaveBeenCalledWith(10);
});
