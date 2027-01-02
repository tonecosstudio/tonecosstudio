import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PieceSearch } from "./PieceSearch";

const model = (id: string, name: string) => ({
  id,
  slug: `slug-${id}`,
  name,
  characterName: "Kratos",
  franchise: "God of War",
  franchiseSlug: "god-of-war",
  coverStorageKey: null,
  tags: [],
});

const gateway = {
  mediaUrl: () => null,
  browse: vi.fn(async () => ({
    items: [{ representative: model("1", "Kratos"), modelCount: 2 }],
  })),
  listCharacterModels: vi.fn(async () => ({
    items: [model("1", "Kratos"), model("2", "Kratos 2")],
    nextCursor: null,
  })),
};

vi.mock("@/hooks/useCatalogGateway", () => ({
  useCatalogGateway: () => gateway,
  nextCatalogCursor: () => undefined,
}));
vi.mock("@/components/catalog/CatalogTaxonomy", () => ({
  catalogCharacterName: (item: { characterName: string }) => item.characterName,
  catalogModelDisplayName: (item: { name: string }) => item.name,
}));

describe("PieceSearch", () => {
  it("abre as versões do personagem e adiciona a escolhida", async () => {
    const onAdd = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PieceSearch onAdd={onAdd} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("Qual peça você tem?"), {
      target: { value: "kratos" },
    });
    fireEvent.click(await screen.findByRole("button", { name: /2 versões/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: /^Kratos 2\s*God of War/ }),
    );
    expect(onAdd).toHaveBeenCalledWith({
      title: "Kratos 2",
      modelSlug: "slug-2",
      approxYear: null,
    });
    expect(gateway.browse).toHaveBeenCalledWith(
      { search: "kratos", limit: 8 },
      expect.anything(),
    );
  });
});
