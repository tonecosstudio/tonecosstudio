import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/layouts/Page", () => ({
  Page: ({
    children,
    title,
  }: {
    children: React.ReactNode;
    title: string;
  }) => (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  ),
}));

vi.mock("@/components/arcade/ArcadeLayout", () => ({
  ArcadeSectionTitle: ({ children }: { children: React.ReactNode }) => (
    <h2>{children}</h2>
  ),
}));

vi.mock("@/components/catalog/CanonicalCatalogImage", () => ({
  CanonicalCatalogImage: () => null,
}));

vi.mock("@/components/catalog/CatalogCopyLink", () => ({
  CatalogCopyLink: () => null,
}));

vi.mock("./catalog/ApprovedModelShowcase", () => ({
  ApprovedModelShowcase: () => null,
}));

// The canonical gateway fails closed without an explicitly configured
// catalog base (the provider returns null and the page renders the
// unavailable state), so — exactly like the grouped-list suite — the
// canonical base is stubbed before the page modules are imported.
const BASE = "https://catalog.example.test/catalogo-api";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VITE_CANONICAL_CATALOG_API_BASE", BASE);
});

// Level 2 of the grouped showcase (owner decision, 2026-12-21): the
// character page lists the character's MODELS as their own cards — each
// collected post is a distinct model (pose/version) with its own detail
// page and gallery. The group is the bridge key (normalized name +
// franchise), read back from the representative model the route names.
// Wire shape mirrors the gateway's strict decoder (and the sibling
// fixtures): gallery_version is required, and telegram_preview must be
// ABSENT for a regular model — an explicit null is rejected as an
// invalid preview.
const nierA = {
  id: "model-2b-a",
  slug: "2b-10871",
  name: "2B",
  code: "ORG-10871",
  category: "Games",
  category_slug: "games",
  franchise: "NieR",
  franchise_slug: "nier",
  folder_path: "console-pc/2b",
  collection: null,
  variant_name: null,
  image_count: 4,
  gallery_version: 1,
  cover_storage_key: "media/model-2b-a/cover/card.webp",
  tags: [],
};

const nierB = {
  ...nierA,
  id: "model-2b-b",
  slug: "2b-11585",
  code: "ORG-11585",
  variant_name: "Versão alternativa",
  image_count: 2,
  cover_storage_key: "media/model-2b-b/cover/card.webp",
};

function setupCharacterFetch(paginate = false) {
  const calls: Array<{ url: URL; init: RequestInit }> = [];
  const fetcher = vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input);
    calls.push({ url, init });
    if (url.pathname.endsWith("/api/models/2b-10871")) {
      return Response.json({
        ...nierA,
        description: null,
        material: null,
        height_cm: null,
      });
    }
    if (url.pathname.endsWith("/api/catalog/character")) {
      if (paginate) {
        return url.searchParams.get("cursor")
          ? Response.json({
              items: [nierB],
              nextCursor: null,
              totalModels: 2,
            })
          : Response.json({
              items: [nierA],
              nextCursor: "models-two",
              totalModels: 2,
            });
      }
      return Response.json({
        items: [nierA, nierB],
        nextCursor: null,
        totalModels: 2,
      });
    }
    throw new Error("Unexpected catalog request: " + url.toString());
  });
  vi.stubGlobal("fetch", fetcher);
  return { calls, fetcher };
}

async function renderCharacter(state?: unknown) {
  const { default: Character } =
    await import("./CatalogCharacterModelsArcade");
  const { CatalogBrowsingProvider } =
    await import("@/services/catalog/catalog-browsing-context");
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <CatalogBrowsingProvider>
        <MemoryRouter
          initialEntries={[
            { pathname: "/modelos/personagem/2b-10871", state },
          ]}
        >
          <Routes>
            <Route path="/modelos" element={<div>LISTA</div>} />
            <Route
              path="/modelos/personagem/:slug"
              element={<Character />}
            />
            <Route path="/modelos/:id" element={<div>FICHA</div>} />
            <Route
              path="/solicitar-orcamento"
              element={<div>ORÇAMENTO</div>}
            />
          </Routes>
        </MemoryRouter>
      </CatalogBrowsingProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Tonecos character models page (grouped showcase, level 2)", () => {
  it("lists the character's models as their own cards with per-model detail links", async () => {
    const { calls } = setupCharacterFetch();
    await renderCharacter();
    const detailLinks = await screen.findAllByRole("link", {
      name: "Ver detalhes de 2B",
    });
    expect(detailLinks).toHaveLength(2);
    expect(detailLinks.map((link) => link.getAttribute("href"))).toEqual([
      "/modelos/2b-10871",
      "/modelos/2b-11585",
    ]);
    // Level 2 selects the page's character title: every model card also
    // renders its own name ("2B") as a level-3 heading.
    expect(
      screen.getByRole("heading", { name: "2B", level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("2 modelos deste personagem"),
    ).toBeInTheDocument();
    const firstCard = detailLinks[0].closest("article")!;
    expect(within(firstCard).getByText("4 fotos")).toBeInTheDocument();
    const secondCard = detailLinks[1].closest("article")!;
    expect(within(secondCard).getByText("2 fotos")).toBeInTheDocument();
    expect(
      within(secondCard).getByText("Versão alternativa"),
    ).toBeInTheDocument();
    const characterCalls = calls.filter(({ url }) =>
      url.pathname.endsWith("/api/catalog/character"),
    );
    expect(characterCalls).toHaveLength(1);
    expect(characterCalls[0].url.searchParams.get("name")).toBe("2B");
    expect(characterCalls[0].url.searchParams.get("franchise")).toBe("nier");
  });

  it("keeps quote selection per model behind the commercial gate", async () => {
    vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "true");
    setupCharacterFetch();
    await renderCharacter();
    const addButtons = await screen.findAllByRole("button", {
      name: "Adicionar à seleção",
    });
    expect(addButtons).toHaveLength(2);
    fireEvent.click(addButtons[0]);
    expect(
      await screen.findByRole("button", { name: "Remover da seleção" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Minha seleção: 1\/50/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Solicitar orçamento dos modelos",
      }),
    ).toHaveAttribute("href", "/solicitar-orcamento");
  });

  it("hides selection actions outside the commercial entry", async () => {
    setupCharacterFetch();
    await renderCharacter();
    expect(
      await screen.findAllByRole("link", { name: "Ver detalhes de 2B" }),
    ).toHaveLength(2);
    expect(
      screen.queryByRole("button", { name: /Adicionar.*seleção/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: "Solicitar orçamento dos modelos",
      }),
    ).not.toBeInTheDocument();
  });

  it("pages the character's models with the character cursor", async () => {
    const { calls } = setupCharacterFetch(true);
    await renderCharacter();
    expect(
      await screen.findByRole("link", { name: "Ver detalhes de 2B" }),
    ).toHaveAttribute("href", "/modelos/2b-10871");
    fireEvent.click(
      screen.getByRole("button", { name: "Próxima página" }),
    );
    const secondPageLink = await screen.findByRole("link", {
      name: "Ver detalhes de 2B",
    });
    expect(secondPageLink).toHaveAttribute("href", "/modelos/2b-11585");
    expect(screen.getByText("Página 2")).toBeInTheDocument();
    const characterCalls = calls.filter(({ url }) =>
      url.pathname.endsWith("/api/catalog/character"),
    );
    expect(
      characterCalls.map(({ url }) => url.searchParams.get("cursor")),
    ).toEqual([null, "models-two"]);
  });

  it("returns to the grouped list with the filters it arrived with", async () => {
    setupCharacterFetch();
    await renderCharacter({
      catalogReturnSearch: "category=games&franchise=nier",
    });
    const back = await screen.findByRole("link", {
      name: /Voltar ao catálogo/,
    });
    expect(back).toHaveAttribute(
      "href",
      "/modelos?category=games&franchise=nier",
    );
  });
});
