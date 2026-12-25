import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { useCatalogUniverses } from "./useCatalogUniverses";

vi.mock("@/hooks/useCatalogGateway", () => ({
  useCatalogGateway: () => ({
    listCategories: async () => [
      { id: "all", label: "Todos", count: 9 },
      { id: "games", label: "Games", count: 3 },
      { id: "vazio", label: "Vazio", count: 0 },
      { id: "animes", label: "Animes", count: 6 },
    ],
  }),
}));

it("deixa de fora o total e os vazios, do maior para o menor", async () => {
  const client = new QueryClient();
  const { result } = renderHook(() => useCatalogUniverses(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(result.current.data?.map((item) => item.id)).toEqual([
    "animes",
    "games",
  ]);
});
