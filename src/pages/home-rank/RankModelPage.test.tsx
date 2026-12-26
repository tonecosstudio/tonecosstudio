import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { CatalogBrowsingProvider } from "@/services/catalog/catalog-browsing-context";
import RankModelPage from "./RankModelPage";

const model = {
  id: "1",
  code: "ORG-1",
  name: "Goku",
  slug: "goku-1",
  franchise: "Dragon Ball",
  franchiseSlug: "dragon-ball",
  category: "Animes",
  categorySlug: "animes",
  characterName: "Goku",
  pieceType: "estatueta",
  tags: [],
  description: null,
  heightCm: null,
  coverStorageKey: "capa",
  galleryVersion: 1,
  imageCount: 3,
};
const photo = (id: string) => ({
  id,
  variantKeys: { detail: `${id}-detail`, card: null, thumb: `${id}-thumb` },
});
const gateway = {
  mediaUrl: (key: string | null) => (key ? `https://img.test/${key}` : null),
  getModel: async () => model,
  listGallery: async () => ({ items: ["a", "b", "c"].map(photo) }),
  listCharacterModels: async () => ({ items: [], totalModels: 1 }),
  browse: async () => ({ items: [] }),
};
vi.mock("@/hooks/useCatalogGateway", () => ({
  useCatalogGateway: () => gateway,
}));
vi.mock("@/components/home-rank/RankChrome", () => ({
  RankChrome: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/home-rank/ModelCollections", () => ({
  ModelCollections: () => null,
}));

describe("fotos da peça", () => {
  it("a miniatura leva à foto e o dedo atualiza a miniatura", async () => {
    render(
      <HelmetProvider>
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter initialEntries={["/modelos/goku-1"]}>
            <CatalogBrowsingProvider>
              <Routes>
                <Route path="/modelos/:slug" element={<RankModelPage />} />
              </Routes>
            </CatalogBrowsingProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </HelmetProvider>,
    );
    const second = await screen.findByRole("button", { name: "Foto 2 de 3" });
    const track = document.querySelector<HTMLElement>(".hr-gallery-main")!;
    expect(track.children).toHaveLength(3);
    Object.defineProperty(track, "clientWidth", { value: 300 });
    const scrollTo = vi.fn();
    track.scrollTo = scrollTo as typeof track.scrollTo;

    fireEvent.click(second);
    expect(scrollTo).toHaveBeenCalledWith({ left: 300, behavior: "smooth" });

    track.scrollLeft = 600;
    fireEvent.scroll(track);
    expect(screen.getByRole("button", { name: "Foto 3 de 3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
