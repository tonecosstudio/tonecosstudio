import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/components/arcade/ArcadeLayout", () => ({
  ArcadeHero: ({
    badge,
    title,
    subtitle,
    compact,
  }: {
    badge: string;
    title: string;
    subtitle: string;
    compact?: boolean;
  }) => (
    <header data-compact={String(Boolean(compact))}>
      <p>{badge}</p>
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </header>
  ),
  ArcadeSectionTitle: ({ children }: { children: ReactNode }) => (
    <h2>{children}</h2>
  ),
  ArcadeCard: ({ children }: { children: ReactNode }) => (
    <article>{children}</article>
  ),
}));

vi.mock("@/components/layouts/Page", () => ({
  Page: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children, open }: { children: ReactNode; open: boolean }) =>
    open ? <div role="dialog">{children}</div> : null,
  DialogContent: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogHeader: ({ children }: { children: ReactNode }) => (
    <header>{children}</header>
  ),
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: ReactNode }) => (
    <p>{children}</p>
  ),
}));

const BASE = "https://catalog.example.test/catalogo-api";
const original = {
  id: "model-one",
  slug: "escultura-original",
  code: "TCS-001",
  name: "Escultura original",
  variant_name: "",
  category: "Originais",
  category_slug: "originais",
  franchise: "Autoral",
  franchise_slug: "autoral",
  collection: null,
  folder_path: null,
  image_count: 2,
  gallery_version: 1,
  cover_storage_key: "media/covers/escultura.webp",
};
const second = {
  ...original,
  id: "model-two",
  slug: "escultura-seguinte",
  name: "Escultura seguinte",
  code: "TCS-002",
};

const telegramId = "tg_" + "a".repeat(24);
const telegram = {
  ...original,
  id: telegramId,
  slug: "telegram-preview",
  name: "Thanos provisório",
  cover_storage_key: null,
  telegram_preview: {
    pending: true,
    cover:
      "/api/telegram-studios/" +
      telegramId +
      "/media/" +
      "b".repeat(64) +
      "/thumb",
  },
};

// Grouped wire shape (level 1): one entry per character — the bridge key
// (normalized name + franchise) — with the representative model embedded.
const originalGroup = {
  name: "escultura original",
  franchise_slug: "autoral",
  model_count: 1,
  image_count: original.image_count,
  representative: original,
};
const secondGroup = {
  name: "escultura seguinte",
  franchise_slug: "autoral",
  model_count: 1,
  image_count: second.image_count,
  representative: second,
};
const telegramGroup = {
  name: "thanos provisorio",
  franchise_slug: "autoral",
  model_count: 1,
  image_count: 1,
  representative: telegram,
};

function setupFetch(
  globalGroups?: Array<typeof originalGroup | typeof telegramGroup>,
) {
  const calls: Array<{ url: URL; init: RequestInit }> = [];
  const fetcher = vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input);
    calls.push({ url, init });
    if (url.pathname.endsWith("/api/franchises")) {
      return Response.json({
        items: [
          { id: "autoral", label: "Autoral", count: 2, category: "originais" },
        ],
        truncated: true,
      });
    }
    if (url.pathname.endsWith("/api/categories")) {
      return Response.json({
        items: [{ id: "originais", label: "Originais", count: 2 }],
      });
    }
    if (url.pathname.endsWith("/api/catalog/grouped")) {
      return Response.json({
        items:
          globalGroups && url.searchParams.get("scope") === "all"
            ? globalGroups
            : [url.searchParams.get("cursor") ? secondGroup : originalGroup],
        nextCursor:
          globalGroups || url.searchParams.get("cursor") ? null : "page-two",
        totalGroups: 2,
        totalModels: 2,
      });
    }
    throw new Error("Unexpected catalog request: " + url.toString());
  });
  vi.stubGlobal("fetch", fetcher);
  return { calls, fetcher };
}

async function renderCatalog(path = "/modelos") {
  const { default: CatalogModelsArcade } =
    await import("./CatalogModelsArcade");
  const { CatalogBrowsingProvider } =
    await import("@/services/catalog/catalog-browsing-context");
  const queryClient = new QueryClient({
    // Match the application's normal query-cache lifetime so forward/back
    // navigation can reuse a recently fetched page.
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CatalogBrowsingProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/modelos" element={<CatalogModelsArcade />} />
          </Routes>
        </MemoryRouter>
      </CatalogBrowsingProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VITE_CANONICAL_CATALOG_API_BASE", BASE);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Tonecos canonical model discovery UI", () => {
  // Decision (owner, 2026-12-21; executed in the front by PR #272,
  // L-GLOBAL): the "Em revisão" scope is closed to the public — the
  // canonical page no longer requests the global scope (globalSearch),
  // so it lists only the published source and no provisional preview
  // appears on it. The two tests below replace the fused-listing
  // assertions that governed the old behavior with the live equivalents
  // of the governed one; the fetch double still offers the fused list
  // under scope=all, and the page must not ask for it.
  // Decision (owner, 2026-12-21): the showcase groups by CHARACTER — one
  // card per character (bridge key: normalized name + franchise). The
  // models of a character live on the character page; the model detail
  // and its gallery stay per model. List assertions below therefore speak
  // of character cards ("Ver modelos de ..."), not model cards.
  it("finds the published source in one search and keeps provisional previews off the canonical public page", async () => {
    const { calls } = setupFetch([originalGroup, telegramGroup]);
    await renderCatalog("/modelos?q=Thanos");
    const historical = await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    expect(historical).toHaveAttribute(
      "href",
      "/modelos/personagem/escultura-original",
    );
    expect(
      screen.queryByRole("link", {
        name: "Ver modelos de Thanos provisório",
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Em revisão")).not.toBeInTheDocument();
    const historicalCard = historical.closest("article")!;
    expect(within(historicalCard).getByText("1 modelo")).toBeInTheDocument();
    expect(
      within(historicalCard).queryByRole("button", {
        name: "Copiar link para Instagram",
      }),
    ).not.toBeInTheDocument();
    expect(
      within(historicalCard).queryByRole("button", { name: /Baixar imagem/ }),
    ).not.toBeInTheDocument();
    expect(
      calls.filter(({ url }) => url.pathname.endsWith("/api/catalog/grouped")),
    ).toHaveLength(1);
    expect(
      calls
        .find(({ url }) => url.pathname.endsWith("/api/catalog/grouped"))
        ?.url.searchParams.get("scope"),
    ).not.toBe("all");
  });

  it("lists only the published source without a search on the canonical public page", async () => {
    const { calls } = setupFetch([originalGroup, telegramGroup]);
    await renderCatalog();
    expect(
      await screen.findByRole("link", {
        name: "Ver modelos de Escultura original",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: "Ver modelos de Thanos provisório",
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Em revisão")).not.toBeInTheDocument();
    const catalogCalls = calls.filter(({ url }) =>
      url.pathname.endsWith("/api/catalog/grouped"),
    );
    expect(catalogCalls).toHaveLength(1);
    expect(catalogCalls[0].url.searchParams.get("scope")).not.toBe("all");
    expect(catalogCalls[0].url.searchParams.has("q")).toBe(false);
  });

  it("restores ordinary image cards in read-only public mode despite the old blanket flag", async () => {
    vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "true");
    vi.stubEnv("VITE_PREVIEW_READ_ONLY", "true");
    const { calls } = setupFetch();
    await renderCatalog("/modelos?category=originais&franchise=autoral");
    expect(
      await screen.findByRole("link", {
        name: "Ver modelos de Escultura original",
      }),
    ).toBeInTheDocument();
    expect(calls.some(({ url }) => url.pathname.endsWith("/api/catalog/grouped"))).toBe(
      true,
    );
    const card = screen
      .getByRole("link", { name: "Ver modelos de Escultura original" })
      .closest("article");
    expect(card).toHaveClass("bg-[hsl(0,0%,7%)]");
    expect(
      within(card!).getByRole("heading", { name: "Escultura original" }),
    ).toBeInTheDocument();
    expect(within(card!).getByText("2 fotos")).toBeInTheDocument();
    expect(
      within(card!).queryByRole("button", {
        name: /Adicionar.*sele\u00e7\u00e3o|Remover.*sele\u00e7\u00e3o/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Imagens em preparação" }),
    ).not.toBeInTheDocument();
  });

  it("labels the read-only selection without implying quote submission", async () => {
    vi.stubEnv("VITE_PUBLIC_CATALOG_MVP", "true");
    vi.stubEnv("VITE_PREVIEW_READ_ONLY", "true");
    setupFetch();
    await renderCatalog();
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    const saved = screen.getByRole("button", {
      name: "Abrir referências salvas com 0 modelos",
    });
    fireEvent.click(saved);
    expect(
      screen.getByText(/O catálogo público não recebe solicitações/),
    ).toBeInTheDocument();
    expect(screen.getByText(/não é enviada ao estúdio/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Abrir seleção para orçamento/ }),
    ).not.toBeInTheDocument();
  });
  it("keeps the model search input and submit button full-width on narrow viewports", async () => {
    setupFetch();
    await renderCatalog();
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });

    const form = screen.getByRole("search", {
      name: "Buscar modelos no catálogo",
    });
    const input = within(form).getByRole("textbox", {
      name: "Pesquisar modelos",
    });
    const submit = within(form).getByRole("button", { name: "Buscar modelos" });

    expect(form).toHaveClass("grid-cols-1");
    expect(form).toHaveClass("sm:grid-cols-[minmax(0,1fr)_auto]");
    expect(input).toHaveClass("w-full");
    expect(submit).toHaveClass("col-start-1", "row-start-2", "w-full");
    expect(submit).toHaveClass("sm:col-start-2", "sm:row-start-1", "sm:w-auto");
    expect(submit).toHaveAttribute("type", "submit");
  });

  it("loads filtered public models without blocking categories behind the retired flag", async () => {
    const { calls } = setupFetch();
    await renderCatalog("/modelos?category=originais&franchise=autoral");
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    expect(
      screen.getByRole("combobox", { name: "Filtrar por categoria" }),
    ).toHaveValue("originais");
    expect(
      screen.getByRole("combobox", { name: "Filtrar por franquia" }),
    ).toHaveValue("autoral");
    expect(
      calls.filter(({ url }) => url.pathname.endsWith("/api/catalog/grouped")),
    ).toHaveLength(1);
  });

  it("shows the ordinary empty result when no non-quarantined models match", async () => {
    const fetcher = vi.fn(async (input: string) => {
      const url = new URL(input);
      if (!url.pathname.endsWith("/api/catalog/grouped"))
        throw new Error("Unexpected request");
      return Response.json({
        items: [],
        nextCursor: null,
        totalGroups: 0,
        totalModels: 0,
      });
    });
    vi.stubGlobal("fetch", fetcher);
    await renderCatalog();
    expect(
      await screen.findByText(
        "Nenhum personagem disponível corresponde aos filtros utilizados. Tente outra busca.",
      ),
    ).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("offers a clear-filter recovery action when a filtered search is empty", async () => {
    const calls: URL[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        const url = new URL(input);
        calls.push(url);
        return Response.json({
          items: url.searchParams.has("q") ? [] : [originalGroup],
          nextCursor: null,
          totalGroups: 1,
          totalModels: 1,
        });
      }),
    );
    await renderCatalog("/modelos?q=escultura");
    expect(
      await screen.findByText(
        "Nenhum personagem disponível corresponde aos filtros utilizados. Tente outra busca.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Limpar filtros e ver o acervo" }),
    );
    expect(
      await screen.findByRole("link", {
        name: "Ver modelos de Escultura original",
      }),
    ).toBeInTheDocument();
    expect(calls.some((url) => !url.searchParams.has("q"))).toBe(true);
  });

  it("uses the shared responsive catalog grid and gives an obvious next-page action", async () => {
    const { calls } = setupFetch();
    await renderCatalog();
    const first = await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    expect(screen.getByRole("banner")).toHaveAttribute("data-compact", "true");
    const grid = first.closest(".grid");
    expect(grid).toHaveClass("lg:grid-cols-4");
    expect(grid).toHaveClass("2xl:grid-cols-5");
    expect(grid).toHaveClass("md:grid-cols-3");
    expect(grid).toHaveClass("grid-cols-2");
    expect(calls[0].url.searchParams.get("limit")).toBe("36");
    expect(screen.getByText(/Há mais personagens/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver página 2" }));
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura seguinte",
    });
    expect(
      screen.getByRole("button", { name: "Voltar à página 1" }),
    ).toBeEnabled();
    expect(
      screen.getByText("Página 2 · 1 personagem nesta página"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Voltar à página 1" }));
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    expect(
      calls.filter((x) => x.url.pathname.endsWith("/api/catalog/grouped")),
    ).toHaveLength(2);
  });

  // Regression (2026-12-21, post-launch live check): the 2026-12-01 hide
  // (ed398497, "hide selection action on catalog cards") removed the card
  // action unconditionally. It was aimed at the public entry, but the
  // same page serves the commercial entry, so the quote journey died at
  // step 1 there — the selection could never leave 0 and the drawer's
  // quote CTA stayed unreachable. PR #279 restored the action on model
  // cards behind the commercial gate (VITE_TONECOS_COMMERCIAL_MVP ===
  // "true" && !publicReadOnly), the same gate the drawer uses for its
  // quote CTA. With the grouped showcase (owner decision, 2026-12-21),
  // the list's cards are CHARACTER cards — a character is not selectable,
  // its models are — so the restored action lives one level down, on the
  // character page's model cards (same gate, same block; proven in
  // CatalogCharacterModelsArcade.integration.test.tsx). These two tests
  // pin the list side of that split.
  it("hides the selection action from character cards outside the commercial entry", async () => {
    vi.stubEnv("VITE_PREVIEW_READ_ONLY", "false");
    const { calls } = setupFetch();
    await renderCatalog();

    const firstLink = await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    const card = firstLink.closest("article")!;
    expect(
      within(card).queryByRole("button", {
        name: /Adicionar.*sele\u00e7\u00e3o|Remover.*sele\u00e7\u00e3o/i,
      }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: /Abrir sele\u00e7\u00e3o para or\u00e7amento com 0 modelos/i,
      }),
    );
    const selection = screen.getByRole("dialog");
    expect(selection).toHaveTextContent("0 de 50 modelos selecionados.");
    expect(selection).toHaveTextContent(
      "Sua sele\u00e7\u00e3o est\u00e1 vazia.",
    );
    expect(calls.every((call) => call.init.method === "GET")).toBe(true);
  });

  it("keeps selection per model in the commercial entry: character cards carry no selection action", async () => {
    vi.stubEnv("VITE_TONECOS_COMMERCIAL_MVP", "true");
    vi.stubEnv("VITE_PREVIEW_READ_ONLY", "false");
    setupFetch();
    await renderCatalog();

    const firstLink = await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    const card = firstLink.closest("article")!;
    expect(
      within(card).queryByRole("button", {
        name: /Adicionar.*sele\u00e7\u00e3o|Remover.*sele\u00e7\u00e3o/i,
      }),
    ).not.toBeInTheDocument();
    // The journey the #279 fix restored continues on the character page:
    // its model cards carry the action (see the character page suite).
    expect(firstLink).toHaveAttribute(
      "href",
      "/modelos/personagem/escultura-original",
    );
  });

  it("keeps advanced filters compact on mobile and applies the drafted search with a category", async () => {
    const { calls } = setupFetch();
    await renderCatalog();
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });

    const toggle = screen.getByRole("button", { name: /Filtros/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "catalog-advanced-filters");
    const panel = document.getElementById("catalog-advanced-filters");
    expect(panel).toHaveClass("hidden");
    expect(panel).not.toHaveClass("md:grid");
    expect(panel?.parentElement).toHaveClass("border-0");
    fireEvent.click(toggle);
    expect(panel).toHaveClass("grid");
    expect(panel?.parentElement).not.toHaveClass("border-0");

    fireEvent.change(
      screen.getByRole("textbox", { name: "Pesquisar modelos" }),
      {
        target: { value: "escultura" },
      },
    );
    fireEvent.focus(
      screen.getByRole("combobox", { name: "Filtrar por categoria" }),
    );
    await screen.findByRole("option", { name: "Originais" });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Filtrar por categoria" }),
      {
        target: { value: "originais" },
      },
    );

    await waitFor(() =>
      expect(
        calls.some(
          ({ url }) =>
            url.pathname.endsWith("/api/catalog/grouped") &&
            url.searchParams.get("q") === "escultura" &&
            url.searchParams.get("category") === "originais",
        ),
      ).toBe(true),
    );
    expect(
      screen.getByRole("textbox", { name: "Pesquisar modelos" }),
    ).toHaveValue("escultura");
  });

  it("blocks short searches without a request and fetches categories only after interaction", async () => {
    const { calls } = setupFetch();
    await renderCatalog("/modelos?q=ab");
    expect(screen.getByRole("status")).toHaveTextContent(
      "ao menos três caracteres",
    );
    expect(calls).toHaveLength(0);

    fireEvent.change(
      screen.getByRole("textbox", { name: "Pesquisar modelos" }),
      {
        target: { value: "escultura" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Buscar modelos" }));
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    expect(
      calls.some((call) => call.url.searchParams.get("q") === "escultura"),
    ).toBe(true);
    expect(
      calls.some((call) => call.url.pathname.endsWith("/api/categories")),
    ).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Filtros/ }));
    fireEvent.focus(
      screen.getByRole("combobox", { name: "Filtrar por categoria" }),
    );
    await waitFor(() =>
      expect(
        calls.some((call) => call.url.pathname.endsWith("/api/categories")),
      ).toBe(true),
    );
    await screen.findByRole("option", { name: "Originais" });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Filtrar por categoria" }),
      {
        target: { value: "originais" },
      },
    );
    await waitFor(() =>
      expect(
        calls.some(
          (call) => call.url.searchParams.get("category") === "originais",
        ),
      ).toBe(true),
    );
  });

  it("blocks excessively long direct-link searches before Worker reads", async () => {
    const { calls } = setupFetch();
    await renderCatalog("/modelos?q=" + "a".repeat(81));
    expect(screen.getByRole("status")).toHaveTextContent(
      "no máximo 80 caracteres",
    );
    expect(calls).toHaveLength(0);
  });

  it("rejects invalid catalog scope from direct links without Worker reads", async () => {
    const cases = [
      "/modelos?category=games%2Fadmin",
      "/modelos?franchise=https%3A%2F%2Fexample.test",
      "/modelos?category=games&franchise=nier&folder=..%2Fadmin",
    ];
    for (const path of cases) {
      const { calls } = setupFetch();
      const result = await renderCatalog(path);
      expect(screen.getByRole("status")).toHaveTextContent(
        "Categoria, franquia ou pasta inválida",
      );
      expect(calls).toHaveLength(0);
      result.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("recovers a failed on-demand category request without a full catalog reload", async () => {
    const calls: string[] = [];
    let categoryAttempts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init: RequestInit) => {
        expect(init.method).toBe("GET");
        const url = new URL(input);
        calls.push(url.pathname);
        if (url.pathname.endsWith("/api/catalog/grouped")) {
          return Response.json({
            items: [originalGroup],
            nextCursor: null,
            totalGroups: 1,
            totalModels: 1,
          });
        }
        if (url.pathname.endsWith("/api/categories")) {
          categoryAttempts += 1;
          return categoryAttempts === 1
            ? new Response("Unavailable", { status: 503 })
            : Response.json({
                items: [{ id: "originais", label: "Originais", count: 2 }],
              });
        }
        throw new Error("unexpected_worker_request: " + url.pathname);
      }),
    );

    await renderCatalog();
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    expect(calls).toHaveLength(1);
    fireEvent.focus(
      screen.getByRole("combobox", { name: "Filtrar por categoria" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar as categorias",
    );
    expect(
      screen.getByRole("combobox", { name: "Filtrar por categoria" }),
    ).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", { name: "Tentar novamente categorias" }),
    );
    await screen.findByRole("option", { name: "Originais" });
    expect(
      screen.getByRole("combobox", { name: "Filtrar por categoria" }),
    ).toBeEnabled();
    expect(categoryAttempts).toBe(2);
    expect(calls.filter((path) => path.endsWith("/api/catalog/grouped"))).toHaveLength(
      1,
    );
  });

  it("recovers a failed franchise request without repeating the catalog scan", async () => {
    const calls: string[] = [];
    let franchiseAttempts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init: RequestInit) => {
        expect(init.method).toBe("GET");
        const url = new URL(input);
        calls.push(url.pathname);
        if (url.pathname.endsWith("/api/catalog/grouped")) {
          return Response.json({
            items: [originalGroup],
            nextCursor: null,
            totalGroups: 1,
            totalModels: 1,
          });
        }
        if (url.pathname.endsWith("/api/franchises")) {
          franchiseAttempts += 1;
          return franchiseAttempts === 1
            ? new Response("Unavailable", { status: 503 })
            : Response.json({
                items: [
                  {
                    id: "autoral",
                    label: "Autoral",
                    count: 2,
                    category: "originais",
                  },
                ],
                truncated: false,
              });
        }
        throw new Error("unexpected_worker_request: " + url.pathname);
      }),
    );

    await renderCatalog();
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    fireEvent.focus(
      screen.getByRole("combobox", { name: "Filtrar por franquia" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível consultar as franquias",
    );
    expect(
      screen.getByRole("combobox", { name: "Filtrar por franquia" }),
    ).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", { name: "Tentar novamente franquias" }),
    );
    await screen.findByRole("option", { name: /Autoral/ });
    expect(
      screen.getByRole("combobox", { name: "Filtrar por franquia" }),
    ).toBeEnabled();
    expect(franchiseAttempts).toBe(2);
    expect(calls.filter((path) => path.endsWith("/api/catalog/grouped"))).toHaveLength(
      1,
    );
  });

  it("fails closed without an explicitly configured HTTPS catalog origin", async () => {
    vi.stubEnv("VITE_CANONICAL_CATALOG_API_BASE", "");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await renderCatalog();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Catálogo temporariamente indisponível",
    );
    expect(
      screen.getByRole("combobox", { name: "Filtrar por categoria" }),
    ).toBeDisabled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("offers a retry after Worker errors, without rendering stale Supabase inventory", async () => {
    let attempts = 0;
    const fetcher = vi.fn(async (input: string, init: RequestInit) => {
      expect(init.method).toBe("GET");
      expect(new URL(input).pathname.endsWith("/api/catalog/grouped")).toBe(true);
      attempts += 1;
      return attempts === 1
        ? new Response("Unavailable", { status: 503 })
        : Response.json({
            items: [originalGroup],
            nextCursor: null,
            totalGroups: 1,
            totalModels: 1,
          });
    });
    vi.stubGlobal("fetch", fetcher);
    await renderCatalog();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível consultar o acervo.",
    );
    expect(
      screen.queryByRole("link", {
        name: "Ver modelos de Escultura original",
      }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    });
    expect(attempts).toBe(2);
  });
});

it("returns to the same catalog search and folder filters after opening a model", async () => {
  const startingPath =
    "/modelos?q=escultura&category=originais&franchise=autoral&folder=esculturas%2Fclassicas";
  const { calls, fetcher: listFetch } = setupFetch();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      const path = new URL(input).pathname;
      if (path.endsWith("/api/models/escultura-original")) {
        return Response.json({
          ...original,
          description: null,
          material: null,
          height_cm: null,
        });
      }
      if (path.endsWith("/api/models/escultura-original/images")) {
        const makeImage = (id: string, role: "cover" | "gallery") => ({
          id,
          role,
          width: 800,
          height: 1000,
          bytes: 4096,
          mime: "image/webp",
          qualityScore: 95,
          sourceSha256: role === "cover" ? "a".repeat(64) : "b".repeat(64),
          variantKeys: {
            thumb: "media/model-one/" + id + "/thumb.webp",
            card:
              role === "cover"
                ? original.cover_storage_key
                : "media/model-one/" + id + "/card.webp",
            detail: "media/model-one/" + id + "/detail.webp",
            original: null,
          },
        });
        return Response.json({
          items: [
            makeImage("image-1", "cover"),
            makeImage("image-2", "gallery"),
          ],
          nextCursor: null,
          total: 2,
          version: 1,
        });
      }
      if (path.endsWith("/api/catalog/character")) {
        return Response.json({
          items: [original],
          nextCursor: null,
          totalModels: 1,
        });
      }
      return listFetch(input, init);
    }),
  );
  const { default: Models } = await import("./CatalogModelsArcade");
  const { default: Character } =
    await import("./CatalogCharacterModelsArcade");
  const { default: Details } = await import("./catalog/CanonicalModelDetails");
  const { CatalogBrowsingProvider } =
    await import("@/services/catalog/catalog-browsing-context");
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CatalogBrowsingProvider>
        <MemoryRouter initialEntries={[startingPath]}>
          <Routes>
            <Route path="/modelos" element={<Models />} />
            <Route
              path="/modelos/personagem/:slug"
              element={<Character />}
            />
            <Route path="/modelos/:id" element={<Details />} />
          </Routes>
        </MemoryRouter>
      </CatalogBrowsingProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(
    await screen.findByRole("link", {
      name: "Ver modelos de Escultura original",
    }),
  );
  fireEvent.click(
    await screen.findByRole("link", {
      name: "Ver detalhes de Escultura original",
    }),
  );
  const back = await screen.findByRole("link", { name: "Voltar ao catálogo" });
  expect(back).toHaveAttribute("href", startingPath);
  fireEvent.click(back);
  await screen.findByRole("link", {
    name: "Ver modelos de Escultura original",
  });
  expect(
    screen.getByRole("textbox", { name: "Pesquisar modelos" }),
  ).toHaveValue("escultura");
  expect(
    screen.getByRole("combobox", { name: "Filtrar por categoria" }),
  ).toHaveValue("originais");
  expect(
    screen.getByRole("combobox", { name: "Filtrar por franquia" }),
  ).toHaveValue("autoral");
  expect(screen.getByText(/Pasta selecionada:/)).toHaveTextContent(
    "esculturas/classicas",
  );
  const catalogReads = calls.filter((call) =>
    call.url.pathname.endsWith("/api/catalog/grouped"),
  );
  expect(catalogReads.length).toBeGreaterThan(0);
  expect(
    catalogReads.every(
      ({ url }) =>
        url.searchParams.get("q") === "escultura" &&
        url.searchParams.get("category") === "originais" &&
        url.searchParams.get("franchise") === "autoral" &&
        url.searchParams.get("folder") === "esculturas/classicas",
    ),
  ).toBe(true);
});

it("hides card selection and preserves page two across model detail navigation", async () => {
  const { calls, fetcher } = setupFetch();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      const pathname = new URL(input).pathname;
      if (pathname.endsWith("/api/models/escultura-seguinte")) {
        return Response.json({
          ...second,
          description: null,
          material: null,
          height_cm: null,
        });
      }
      if (pathname.endsWith("/api/models/escultura-seguinte/images")) {
        const image = (id: string, role: "cover" | "gallery") => ({
          id,
          role,
          width: 800,
          height: 1000,
          bytes: 4096,
          mime: "image/webp",
          qualityScore: 92,
          sourceSha256: role === "cover" ? "a".repeat(64) : "b".repeat(64),
          variantKeys: {
            thumb: "media/model-two/" + id + "/thumb.webp",
            card:
              role === "cover"
                ? second.cover_storage_key
                : "media/model-two/" + id + "/card.webp",
            detail: "media/model-two/" + id + "/detail.webp",
            original: null,
          },
        });
        return Response.json({
          items: [image("image-1", "cover"), image("image-2", "gallery")],
          nextCursor: null,
          total: 2,
          version: 1,
        });
      }
      if (pathname.endsWith("/api/catalog/character")) {
        return Response.json({
          items: [second],
          nextCursor: null,
          totalModels: 1,
        });
      }
      return fetcher(input, init);
    }),
  );
  const { default: Models } = await import("./CatalogModelsArcade");
  const { default: Character } =
    await import("./CatalogCharacterModelsArcade");
  const { default: Details } = await import("./catalog/CanonicalModelDetails");
  const { CatalogBrowsingProvider } =
    await import("@/services/catalog/catalog-browsing-context");
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CatalogBrowsingProvider>
        <MemoryRouter initialEntries={["/modelos"]}>
          <Routes>
            <Route path="/modelos" element={<Models />} />
            <Route
              path="/modelos/personagem/:slug"
              element={<Character />}
            />
            <Route path="/modelos/:id" element={<Details />} />
          </Routes>
        </MemoryRouter>
      </CatalogBrowsingProvider>
    </QueryClientProvider>,
  );
  const firstCard = await screen.findByRole("link", {
    name: "Ver modelos de Escultura original",
  });
  expect(
    within(firstCard.closest("article")!).queryByRole("button", {
      name: /Adicionar.*sele\u00e7\u00e3o|Remover.*sele\u00e7\u00e3o/i,
    }),
  ).not.toBeInTheDocument();

  fireEvent.click(
    screen.getByRole("button", { name: /Pr\u00f3xima p\u00e1gina/ }),
  );
  const nextCard = await screen.findByRole("link", {
    name: "Ver modelos de Escultura seguinte",
  });
  expect(
    within(nextCard.closest("article")!).queryByRole("button", {
      name: /Adicionar.*sele\u00e7\u00e3o|Remover.*sele\u00e7\u00e3o/i,
    }),
  ).not.toBeInTheDocument();

  fireEvent.click(nextCard);
  fireEvent.click(
    await screen.findByRole("link", {
      name: "Ver detalhes de Escultura seguinte",
    }),
  );
  const back = await screen.findByRole("link", {
    name: /Voltar ao cat\u00e1logo/,
  });
  expect(back).toHaveAttribute("href", "/modelos");
  fireEvent.click(back);

  const returnedCard = await screen.findByRole("link", {
    name: "Ver modelos de Escultura seguinte",
  });
  await waitFor(() => expect(returnedCard).toHaveFocus());
  expect(
    screen.getByText(/P\u00e1gina 2 \u00b7 1 personagem nesta p\u00e1gina/),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: /P\u00e1gina anterior/ }),
  ).toBeEnabled();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Abrir sele\u00e7\u00e3o para or\u00e7amento com 0 modelos/i,
    }),
  );
  const selection = screen.getByRole("dialog");
  expect(selection).toHaveTextContent("0 de 50 modelos selecionados.");
  expect(selection).toHaveTextContent("Sua sele\u00e7\u00e3o est\u00e1 vazia.");
  expect(selection).toHaveTextContent("Nenhum or\u00e7amento foi enviado.");
  expect(calls.every(({ init }) => init.method === "GET")).toBe(true);
});

describe("Tonecos shareable model detail UI", () => {
  it("loads a versioned gallery, selects images and pages without submitting an order", async () => {
    const requests: Array<{ url: URL; method: string }> = [];
    const image = (id: string) => ({
      id,
      role: id === "img-one" ? "cover" : "gallery",
      width: 800,
      height: 1000,
      bytes: 4096,
      mime: "image/webp",
      qualityScore: 95,
      sourceSha256: "sha-" + id,
      variantKeys: {
        thumb: "media/thumb/" + id + ".webp",
        card: "media/card/" + id + ".webp",
        detail: "media/detail/" + id + ".webp",
        original: null,
      },
    });
    const fetcher = vi.fn(async (input: string, init: RequestInit) => {
      const url = new URL(input);
      requests.push({ url, method: init.method ?? "" });
      if (url.pathname.endsWith("/api/models/escultura-original")) {
        return Response.json({
          ...original,
          // The Worker detail and first gallery cover must describe the same
          // published photograph; unrelated cover keys are now fail-closed.
          cover_storage_key: "media/card/img-one.webp",
          description: "Modelo publicado e revisado",
          height_cm: 28,
          material: "Resina",
        });
      }
      if (url.pathname.endsWith("/api/models/escultura-original/images")) {
        expect(url.searchParams.get("v")).toBe("1");
        expect(url.searchParams.get("limit")).toBe("24");
        const next = url.searchParams.get("cursor") === "gallery-two";
        return Response.json({
          items: [image(next ? "img-two" : "img-one")],
          total: 2,
          version: 1,
          nextCursor: next ? null : "gallery-two",
        });
      }
      throw new Error("Unexpected detail request: " + url);
    });
    vi.stubGlobal("fetch", fetcher);
    const { default: CanonicalModelDetails } =
      await import("./catalog/CanonicalModelDetails");
    const { CatalogBrowsingProvider } =
      await import("@/services/catalog/catalog-browsing-context");
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <CatalogBrowsingProvider>
          <MemoryRouter initialEntries={["/modelos/escultura-original"]}>
            <Routes>
              <Route path="/modelos/:id" element={<CanonicalModelDetails />} />
            </Routes>
          </MemoryRouter>
        </CatalogBrowsingProvider>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", { name: "Escultura original" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", {
        name: "Ver imagem 1 de Escultura original",
      }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("img", {
        name: "Referência visual de Escultura original",
      }),
    ).toHaveAttribute("src", BASE + "/media/detail/img-one.webp");
    fireEvent.click(
      screen.getByRole("button", { name: "Carregar mais imagens" }),
    );
    const secondImage = await screen.findByRole("button", {
      name: "Ver imagem 2 de Escultura original",
    });
    fireEvent.click(secondImage);
    expect(
      screen.getByRole("img", {
        name: "Referência visual de Escultura original",
      }),
    ).toHaveAttribute("src", BASE + "/media/detail/img-two.webp");
    expect(
      screen.getByRole("heading", { name: "Peça sob consulta" }),
    ).toBeInTheDocument();
    expect(requests.every((request) => request.method === "GET")).toBe(true);
    expect(requests).toHaveLength(3);
  });

  it("retries a failed detail request without falling back to unpublished models", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init: RequestInit) => {
        expect(init.method).toBe("GET");
        expect(
          new URL(input).pathname.endsWith("/api/models/escultura-original"),
        ).toBe(true);
        calls += 1;
        return calls === 1
          ? new Response("Not available", { status: 503 })
          : Response.json({ ...original, gallery_version: 0, image_count: 0 });
      }),
    );
    const { default: Details } =
      await import("./catalog/CanonicalModelDetails");
    const { CatalogBrowsingProvider } =
      await import("@/services/catalog/catalog-browsing-context");
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <CatalogBrowsingProvider>
          <MemoryRouter initialEntries={["/modelos/escultura-original"]}>
            <Routes>
              <Route path="/modelos/:id" element={<Details />} />
            </Routes>
          </MemoryRouter>
        </CatalogBrowsingProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar este modelo publicado",
    );
    expect(
      screen.queryByRole("heading", { name: "Escultura original" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(
      await screen.findByRole("heading", { name: "Escultura original" }),
    ).toBeInTheDocument();
    expect(calls).toBe(2);
    expect(
      screen.getByRole("heading", { name: "Peça sob consulta" }),
    ).toBeInTheDocument();
  });

  it("makes a failed versioned gallery retryable without inventing photographs", async () => {
    let galleryCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init: RequestInit) => {
        expect(init.method).toBe("GET");
        const url = new URL(input);
        if (url.pathname.endsWith("/api/models/escultura-original")) {
          return Response.json({
            ...original,
            description: null,
            material: null,
            height_cm: null,
          });
        }
        if (url.pathname.endsWith("/api/models/escultura-original/images")) {
          galleryCalls += 1;
          return galleryCalls === 1
            ? new Response("Unavailable", { status: 503 })
            : Response.json({
                items: [],
                total: 0,
                version: 1,
                nextCursor: null,
              });
        }
        throw new Error("Unexpected request: " + url.toString());
      }),
    );
    const { default: Details } =
      await import("./catalog/CanonicalModelDetails");
    const { CatalogBrowsingProvider } =
      await import("@/services/catalog/catalog-browsing-context");
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <CatalogBrowsingProvider>
          <MemoryRouter initialEntries={["/modelos/escultura-original"]}>
            <Routes>
              <Route path="/modelos/:id" element={<Details />} />
            </Routes>
          </MemoryRouter>
        </CatalogBrowsingProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A galeria não pôde ser carregada",
    );
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await waitFor(() => expect(galleryCalls).toBe(2));
    // A published model declares two images: an empty gallery on retry is
    // inconsistent, not a legitimate zero-image collection.
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A galeria não pôde ser carregada",
    );
    expect(
      screen.queryByText("Nenhuma imagem publicada nesta galeria."),
    ).not.toBeInTheDocument();
    // Auditoria UI/UX item 10 (leva 2): a linha "Imagens publicadas" saiu
    // do <dl> público da ficha — status de sistema ("Verificando…",
    // "Indisponível", contagem) não é atributo da peça. As verificações
    // de galeria destes testes passam a se provar pelas imagens
    // renderizadas, pelos alertas e pelas chamadas, sem a leitura do <dd>.
    expect(screen.queryByText("Imagens publicadas")).not.toBeInTheDocument();
  });
});

it("discovers and filters franchises on demand without catalog-wide requests", async () => {
  const { calls } = setupFetch();
  await renderCatalog("/modelos?category=originais");
  await screen.findByRole("link", {
    name: "Ver modelos de Escultura original",
  });
  expect(
    calls.filter((c) => c.url.pathname.endsWith("/api/franchises")),
  ).toHaveLength(0);

  fireEvent.focus(
    screen.getByRole("combobox", { name: "Filtrar por franquia" }),
  );
  await waitFor(() => {
    expect(
      calls.filter((c) => c.url.pathname.endsWith("/api/franchises")),
    ).toHaveLength(1);
  });
  const first = calls.find((c) => c.url.pathname.endsWith("/api/franchises"))!;
  expect(first.url.searchParams.get("category")).toBe("originais");
  expect(first.url.searchParams.get("limit")).toBe("24");
  expect(
    await screen.findByText(/lista mostra apenas parte das franquias/i),
  ).toBeDefined();

  fireEvent.change(
    screen.getByRole("combobox", { name: "Filtrar por franquia" }),
    {
      target: { value: "autoral" },
    },
  );
  await waitFor(() => {
    expect(
      calls.some(
        (c) =>
          c.url.pathname.endsWith("/api/catalog/grouped") &&
          c.url.searchParams.get("franchise") === "autoral",
      ),
    ).toBe(true);
  });
  expect(calls.every((c) => c.init.method === "GET")).toBe(true);
});

it("only searches franchise names when explicitly requested, with an indexed bounded query", async () => {
  const { calls } = setupFetch();
  await renderCatalog("/modelos?category=originais");
  await screen.findByRole("link", {
    name: "Ver modelos de Escultura original",
  });
  const search = screen.getByRole("textbox", { name: "Pesquisar franquias" });
  fireEvent.change(search, { target: { value: "autoral" } });
  expect(
    calls.filter((c) => c.url.pathname.endsWith("/api/franchises")),
  ).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Buscar franquias" }));
  await waitFor(() => {
    expect(
      calls.some(
        (c) =>
          c.url.pathname.endsWith("/api/franchises") &&
          c.url.searchParams.get("q") === "autoral" &&
          c.url.searchParams.get("limit") === "24",
      ),
    ).toBe(true);
  });
});

it("preserves a canonical folder filter through model reads and clears it explicitly", async () => {
  const { calls } = setupFetch();
  await renderCatalog(
    "/modelos?category=originais&franchise=autoral&folder=personagens",
  );
  await screen.findByRole("link", {
    name: "Ver modelos de Escultura original",
  });
  const requests = calls.filter((c) => c.url.pathname.endsWith("/api/catalog/grouped"));
  expect(requests).toHaveLength(1);
  expect(requests[0].url.searchParams.get("category")).toBe("originais");
  expect(requests[0].url.searchParams.get("franchise")).toBe("autoral");
  expect(requests[0].url.searchParams.get("folder")).toBe("personagens");
  expect(screen.getByText(/Pasta selecionada:/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Limpar pasta" }));
  await waitFor(() => {
    expect(
      calls.some(
        (c) =>
          c.url.pathname.endsWith("/api/catalog/grouped") &&
          !c.url.searchParams.has("folder"),
      ),
    ).toBe(true);
  });
});

it("blocks multi-page cursor cycles but still allows revisiting the next cached page", async () => {
  const cursors: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      expect(init.method).toBe("GET");
      const url = new URL(input);
      if (!url.pathname.endsWith("/api/catalog/grouped")) {
        throw new Error("unexpected_catalog_endpoint: " + url.pathname);
      }
      const cursor = url.searchParams.get("cursor");
      cursors.push(cursor ?? "");
      const pageIndex = cursor === null ? 1 : cursor === "page-two" ? 2 : 3;
      const model = {
        ...original,
        id: "model-" + pageIndex,
        slug: "escultura-" + pageIndex,
        name: "Escultura " + pageIndex,
        code: "TS-" + pageIndex,
      };
      const group = {
        name: model.name.toLowerCase(),
        franchise_slug: "autoral",
        model_count: 1,
        image_count: model.image_count,
        representative: model,
      };
      return Response.json({
        items: [group],
        nextCursor:
          pageIndex === 1
            ? "page-two"
            : pageIndex === 2
              ? "page-three"
              : "page-two",
        totalGroups: 3,
        totalModels: 3,
      });
    }),
  );

  await renderCatalog();
  await screen.findByRole("link", { name: "Ver modelos de Escultura 1" });
  fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
  await screen.findByRole("link", { name: "Ver modelos de Escultura 2" });
  fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
  await screen.findByRole("link", { name: "Ver modelos de Escultura 3" });
  expect(screen.getByRole("button", { name: "Próxima página" })).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent(
    "retornaria a uma página já visitada",
  );
  expect(cursors).toEqual(["", "page-two", "page-three"]);

  fireEvent.click(screen.getByRole("button", { name: "Página anterior" }));
  await screen.findByRole("link", { name: "Ver modelos de Escultura 2" });
  expect(screen.getByRole("button", { name: "Próxima página" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
  await screen.findByRole("link", { name: "Ver modelos de Escultura 3" });
  expect(cursors).toEqual(["", "page-two", "page-three"]);
});

it("does not issue catalog reads when folder scope is absent", async () => {
  const { calls } = setupFetch();
  await renderCatalog("/modelos?folder=personagens");
  expect(
    await screen.findByText(/A pasta requer uma categoria/i),
  ).toBeInTheDocument();
  expect(
    calls.filter((c) => c.url.pathname.endsWith("/api/catalog/grouped")),
  ).toHaveLength(0);
});
