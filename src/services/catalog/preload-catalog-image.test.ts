import { afterEach, describe, expect, it } from "vitest";
import { preloadCatalogImage } from "./preload-catalog-image";

afterEach(() => {
  document.head.innerHTML = "";
});

function preloadLinks(): HTMLLinkElement[] {
  return Array.from(
    document.head.querySelectorAll<HTMLLinkElement>(
      'link[rel="preload"][as="image"]',
    ),
  );
}

describe("preloadCatalogImage", () => {
  it("injects a high-priority image preload for the URL", () => {
    preloadCatalogImage("https://media.test/media/a/card.webp");

    const links = preloadLinks();
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe(
      "https://media.test/media/a/card.webp",
    );
    expect(links[0].getAttribute("fetchpriority")).toBe("high");
  });

  it("ignores missing URLs", () => {
    preloadCatalogImage(null);
    preloadCatalogImage(undefined);
    preloadCatalogImage("");

    expect(preloadLinks()).toHaveLength(0);
  });

  it("injects a given URL only once", () => {
    preloadCatalogImage("https://media.test/media/b/card.webp");
    preloadCatalogImage("https://media.test/media/b/card.webp");

    expect(preloadLinks()).toHaveLength(1);
  });

  it("leaves a preload that is already in the document alone", () => {
    const existing = document.createElement("link");
    existing.setAttribute("rel", "preload");
    existing.setAttribute("as", "image");
    existing.setAttribute("href", "https://media.test/media/c/card.webp");
    document.head.appendChild(existing);

    preloadCatalogImage("https://media.test/media/c/card.webp");

    expect(preloadLinks()).toHaveLength(1);
  });
});
