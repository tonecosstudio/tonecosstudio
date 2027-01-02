import { describe, expect, it, vi } from "vitest";
import { createSupabasePublicCatalogGateway } from "./public-catalog-gateway";

const CONFIG = {
  url: "https://rgsgxrkesreefxttwzlx.supabase.co",
  publishableKey: "sb_publishable_test_key",
  mediaBaseUrl: "https://tonartstudio.com.br/catalogo-api/",
};

const row = {
  id: "mdl-123",
  slug: "animal-original",
  code: "TCS-123",
  name: "Escultura original",
  variant_name: "Versão A",
  category: "Originais",
  category_slug: "originais",
  franchise: "Autoral",
  franchise_slug: "autoral",
  collection: null,
  folder_path: null,
  image_count: 3,
  gallery_version: 1,
  cover_storage_key: "media/mdl_abc/img_def/card.webp",
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status });
}

describe("supabase public catalog transport", () => {
  it("reads a catalog page through the public_catalog_page RPC", async () => {
    const io = vi.fn(async () =>
      jsonResponse({ items: [row], nextCursor: "next" }),
    );
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    const result = await gateway.listPage({
      category: "originais",
      search: "animal",
      limit: 24,
    });
    expect(io).toHaveBeenCalledTimes(1);
    const [url, options] = io.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      "https://rgsgxrkesreefxttwzlx.supabase.co/rest/v1/rpc/public_catalog_page",
    );
    expect(options.method).toBe("POST");
    expect(options.credentials).toBe("omit");
    expect(options.headers).toMatchObject({
      apikey: "sb_publishable_test_key",
      Authorization: "Bearer sb_publishable_test_key",
    });
    expect(JSON.parse(String(options.body))).toEqual({
      p_category: "originais",
      p_franchise: null,
      p_folder: null,
      p_character_id: null,
      p_attribute_id: null,
      p_query: "animal",
      p_global: false,
      p_limit: 24,
      p_cursor: null,
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: "mdl-123",
      slug: "animal-original",
      coverStorageKey: "media/mdl_abc/img_def/card.webp",
    });
    expect(result.nextCursor).toBe("next");
  });

  const browsePage = (items: unknown[], total = 7) => ({
    items,
    total_groups: total,
    total_models: 42,
    types: { estatueta: 40, busto: 2, desconhecido: 9 },
  });
  const group = { model_count: 2, image_count: 5, representative: row };

  it("reads the showcase through the public_catalog_browse RPC", async () => {
    const io = vi.fn(async () =>
      jsonResponse(
        browsePage([
          {
            ...group,
            representative: {
              ...row,
              character_name: "Escultura",
              piece_type: "busto",
            },
          },
        ]),
      ),
    );
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    const result = await gateway.browse({
      search: "2b",
      type: "busto",
      sort: "az",
      limit: 36,
    });
    const [url, options] = io.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      "https://rgsgxrkesreefxttwzlx.supabase.co/rest/v1/rpc/public_catalog_browse",
    );
    expect(JSON.parse(String(options.body))).toEqual({
      p_category: null,
      p_franchise: null,
      p_type: "busto",
      p_query: "2b",
      p_sort: "az",
      p_limit: 36,
      p_offset: 0,
    });
    expect(result).toMatchObject({
      nextOffset: 1,
      totalGroups: 7,
      totalModels: 42,
      types: { estatueta: 40, busto: 2 },
    });
    expect(result.types).not.toHaveProperty("desconhecido");
    expect(result.items[0]).toMatchObject({
      modelCount: 2,
      representative: { characterName: "Escultura", pieceType: "busto" },
    });
  });

  it("ends the showcase at the reported total and refuses bad filters", async () => {
    const io = vi.fn(async () => jsonResponse(browsePage([group], 37)));
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    await expect(
      gateway.browse({ limit: 36, offset: 36 }),
    ).resolves.toMatchObject({ nextOffset: null });
    for (const [filters, error] of [
      [{ search: "a" }, "catalog_search_length_invalid"],
      [{ category: "../x" }, "catalog_category_invalid"],
      [{ franchise: "../x" }, "catalog_franchise_invalid"],
      [{ limit: 61 }, "catalog_limit_invalid"],
      [{ offset: -1 }, "catalog_cursor_invalid"],
    ] as const) {
      await expect(gateway.browse(filters)).rejects.toThrow(error);
    }
    expect(io).toHaveBeenCalledTimes(1);
  });

  it.each([
    [null, "invalid_catalog_browse_page"],
    [{ items: null }, "invalid_catalog_browse_page_items"],
    [browsePage([group, group]), "invalid_catalog_group"],
    [browsePage([{ ...group, model_count: 0 }]), "invalid_catalog_group"],
  ])("refuses a broken showcase payload %#", async (payload, error) => {
    const gateway = createSupabasePublicCatalogGateway(
      (async () => jsonResponse(payload)) as typeof fetch,
      CONFIG,
    );
    await expect(gateway.browse()).rejects.toThrow(error);
  });

  it("reads a character's models through the public_catalog_character_models RPC", async () => {
    const io = vi.fn(async () =>
      jsonResponse({ items: [row], nextCursor: null, totalModels: 1 }),
    );
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    const result = await gateway.listCharacterModels({
      name: "Escultura original",
      franchiseSlug: "autoral",
      limit: 36,
    });
    const [url, options] = io.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      "https://rgsgxrkesreefxttwzlx.supabase.co/rest/v1/rpc/public_catalog_character_models",
    );
    expect(JSON.parse(String(options.body))).toEqual({
      p_name: "Escultura original",
      p_franchise: "autoral",
      p_limit: 36,
      p_cursor: null,
      p_type: null,
    });
    expect(result.totalModels).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].slug).toBe("animal-original");
  });

  it("reads categories through the public_catalog_categories RPC", async () => {
    const io = vi.fn(async () =>
      jsonResponse({
        items: [
          { id: "all", label: "Todos", count: 1, cover_storage_key: null },
          {
            id: "originais",
            label: "Originais",
            count: 1,
            cover_storage_key: "media/mdl_abc/img_def/card.webp",
          },
        ],
      }),
    );
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    const categories = await gateway.listCategories();
    const [url] = io.mock.calls[0] as unknown as [string];
    expect(url).toBe(
      "https://rgsgxrkesreefxttwzlx.supabase.co/rest/v1/rpc/public_catalog_categories",
    );
    expect(categories.map((category) => category.id)).toEqual([
      "all",
      "originais",
    ]);
  });

  it("maps a null model RPC result to catalog_request_failed_404", async () => {
    const io = vi.fn(async () => jsonResponse(null));
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    await expect(gateway.getModel("animal-original")).rejects.toThrow(
      "catalog_request_failed_404",
    );
    const [url, options] = io.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/rest/v1/rpc/public_catalog_model");
    expect(JSON.parse(String(options.body))).toEqual({
      p_slug: "animal-original",
    });
  });

  it("maps the __status sentinel to the Worker HTTP error shape", async () => {
    const io = vi.fn(async () => jsonResponse({ __status: 404 }));
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    await expect(
      gateway.listFolders({
        category: "originais",
        franchise: "autoral",
        parent: "nao-existe",
      }),
    ).rejects.toThrow("catalog_request_failed_404");
  });

  it("reads the gallery through the public_catalog_gallery RPC", async () => {
    const image = {
      id: "img-1",
      role: "cover",
      width: 800,
      height: 1000,
      bytes: 12345,
      mime: "image/webp",
      qualityScore: 0.9,
      sourceSha256: "a".repeat(64),
      variantKeys: {
        thumb: "media/mdl_abc/img_def/thumb.webp",
        card: "media/mdl_abc/img_def/card.webp",
        detail: "media/mdl_abc/img_def/detail.webp",
      },
    };
    const io = vi.fn(async () =>
      jsonResponse({ items: [image], nextCursor: null, total: 1, version: 1 }),
    );
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    const page = await gateway.listGallery("animal-original", { version: 1 });
    const [url, options] = io.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/rest/v1/rpc/public_catalog_gallery");
    expect(JSON.parse(String(options.body))).toEqual({
      p_slug: "animal-original",
      p_version: 1,
      p_limit: 24,
      p_cursor: null,
    });
    expect(page.items).toHaveLength(1);
    expect(page.total).toBe(1);
  });

  it("builds media URLs on the Cloudflare media base, not on Supabase Storage", () => {
    const io = vi.fn();
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    expect(gateway.mediaUrl("media/mdl_abc/img_def/card.webp")).toBe(
      "https://tonartstudio.com.br/catalogo-api/media/mdl_abc/img_def/card.webp",
    );
    expect(gateway.mediaUrl("api/models/animal-original")).toBeNull();
    expect(gateway.mediaUrl(null)).toBeNull();
    expect(io).not.toHaveBeenCalled();
  });

  it("returns null media URLs without a configured Cloudflare media base", () => {
    const io = vi.fn();
    const gateway = createSupabasePublicCatalogGateway(io as typeof fetch, {
      url: CONFIG.url,
      publishableKey: CONFIG.publishableKey,
    });
    expect(gateway.mediaUrl("media/mdl_abc/img_def/card.webp")).toBeNull();
    expect(io).not.toHaveBeenCalled();
  });

  it("refuses unconfigured or placeholder Supabase settings", () => {
    const io = vi.fn();
    expect(() =>
      createSupabasePublicCatalogGateway(io as typeof fetch, {
        url: "http://127.0.0.1:54321",
        publishableKey: "local-unconfigured-publishable-key",
      }),
    ).toThrow("catalog_endpoint_not_configured");
    expect(() =>
      createSupabasePublicCatalogGateway(io as typeof fetch, {
        url: "https://your-project.supabase.co",
        publishableKey: "your-supabase-publishable-key",
      }),
    ).toThrow("catalog_endpoint_not_configured");
    expect(io).not.toHaveBeenCalled();
  });

  it("strips PostgreSQL base64 line wraps from the page cursor so the next RPC call accepts it (D1)", async () => {
    // public_catalog_page encodes its keyset cursor with PostgreSQL
    // base64, which wraps at 76 characters; the anchor is the one
    // measured live in SITE-CARGA-PROVA D1 (page 13 of the full view,
    // after 720 items).
    const cleanCursor =
      "eyJuYW1lIjoiQW15IFJvc2UsIEJpZyB0aGUgQ2F0IGUgQ3JlYW0gdGhlIFJhYmJpdCIsImlkIjoib3JnLTIxMTg0In0=";
    const wrappedCursor =
      "eyJuYW1lIjoiQW15IFJvc2UsIEJpZyB0aGUgQ2F0IGUgQ3JlYW0gdGhlIFJhYmJpdCIsImlkIjoi\nb3JnLTIxMTg0In0=";
    const io = vi.fn(async (_input: unknown, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {
        p_cursor: string | null;
      };
      if (body.p_cursor !== null && /\s/.test(body.p_cursor)) {
        // The real RPC rejects a whitespace-bearing cursor verbatim.
        return jsonResponse({ message: "invalid cursor" }, 400);
      }
      return body.p_cursor === null
        ? jsonResponse({ items: [row], nextCursor: wrappedCursor })
        : jsonResponse({ items: [row], nextCursor: null });
    });
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    const first = await gateway.listPage({ limit: 60 });
    expect(first.nextCursor).toBe(cleanCursor);
    const second = await gateway.listPage({
      limit: 60,
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    const [, secondOptions] = io.mock.calls[1] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(secondOptions.body)).p_cursor).toBe(cleanCursor);
  });

  it("sanitizes a whitespace-bearing caller cursor before it reaches the RPC", async () => {
    const io = vi.fn(async () =>
      jsonResponse({ items: [row], nextCursor: null }),
    );
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    await gateway.listPage({ limit: 24, cursor: "eyJuYW1lIjoi\nQW5hIn0=" });
    const [, options] = io.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(options.body)).p_cursor).toBe(
      "eyJuYW1lIjoiQW5hIn0=",
    );
  });

  it("strips line wraps from gallery cursors before returning and reusing them", async () => {
    const image = {
      id: "img-1",
      role: "cover",
      width: 800,
      height: 1000,
      bytes: 12345,
      mime: "image/webp",
      qualityScore: 0.9,
      sourceSha256: "a".repeat(64),
      variantKeys: {
        thumb: "media/mdl_abc/img_def/thumb.webp",
        card: "media/mdl_abc/img_def/card.webp",
        detail: "media/mdl_abc/img_def/detail.webp",
      },
    };
    const cleanCursor = "eyJvZmZzZXQiOjI0LCJ2IjoxfQ==";
    const wrappedCursor = "eyJvZmZzZXQiOjI0\nLCJ2IjoxfQ==";
    const io = vi.fn(async (_input: unknown, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {
        p_cursor: string | null;
      };
      if (body.p_cursor !== null && /\s/.test(body.p_cursor)) {
        return jsonResponse({ message: "invalid cursor" }, 400);
      }
      return body.p_cursor === null
        ? jsonResponse({
            items: [image],
            nextCursor: wrappedCursor,
            total: 2,
            version: 1,
          })
        : jsonResponse({
            items: [image],
            nextCursor: null,
            total: 2,
            version: 1,
          });
    });
    const gateway = createSupabasePublicCatalogGateway(
      io as typeof fetch,
      CONFIG,
    );
    const first = await gateway.listGallery("animal-original", {
      version: 1,
    });
    expect(first.nextCursor).toBe(cleanCursor);
    const second = await gateway.listGallery("animal-original", {
      version: 1,
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    const [, secondOptions] = io.mock.calls[1] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(secondOptions.body)).p_cursor).toBe(cleanCursor);
  });
});
