import { render, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { expect, it } from "vitest";
import SEOHead from "@/components/SEOHead";
import { handOverHead } from "./page-head";

it("troca os dados da página sem dobrar e mantém o bloqueio do Google", async () => {
  document.head.innerHTML =
    '<meta name="robots" content="noindex" /><meta name="description" content="geral" /><meta property="og:image" content="/geral.png" /><link rel="canonical" href="/geral" />';
  handOverHead();
  render(
    <HelmetProvider>
      <SEOHead title="Contato" description="Fale com a gente" />
    </HelmetProvider>,
  );
  const all = (query: string) => document.head.querySelectorAll(query);
  await waitFor(() =>
    expect(all('meta[name="description"]')[0].getAttribute("content")).toBe(
      "Fale com a gente",
    ),
  );
  for (const query of [
    'meta[name="description"]',
    'meta[property="og:image"]',
    'link[rel="canonical"]',
    'meta[name="robots"]',
  ])
    expect(all(query), query).toHaveLength(1);
});
