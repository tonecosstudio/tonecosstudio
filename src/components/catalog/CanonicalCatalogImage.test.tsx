import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CanonicalCatalogImage } from "./CanonicalCatalogImage";

afterEach(() => vi.unstubAllEnvs());

describe("CanonicalCatalogImage", () => {
  it("keeps ordinary image sources visible during SpecialSTL review", () => {
    const { container } = render(
      <CanonicalCatalogImage
        src="/catalogo-api/media/model-one/detail.webp"
        fallbackSrc="/catalogo-api/media/model-one/card.webp"
        alt="Modelo em revisão"
        fallbackLabel="Sem prévia"
      />,
    );
    expect(container.querySelector("img")).toHaveAttribute("src", "/catalogo-api/media/model-one/detail.webp");
    expect(screen.queryByText("Imagem em revisão")).not.toBeInTheDocument();
  });
  it("shows the official image and a readable placeholder when loading fails", () => {
    render(
      <CanonicalCatalogImage
        src="/catalogo-api/media/model-one/card.webp"
        alt="Escultura original"
      />,
    );
    const image = screen.getByRole("img", { name: "Escultura original" });
    expect(image).toHaveAttribute(
      "src",
      "/catalogo-api/media/model-one/card.webp",
    );
    fireEvent.error(image);
    expect(screen.queryByRole("img", { name: "Escultura original" })).not.toBeInTheDocument();
    expect(screen.getByText("Imagem indisponível")).toBeInTheDocument();
  });

  it("recovers when the selected model changes to another valid image", () => {
    const { rerender } = render(
      <CanonicalCatalogImage src="/catalogo-api/media/first.webp" alt="Primeiro" />,
    );
    fireEvent.error(screen.getByRole("img", { name: "Primeiro" }));
    rerender(
      <CanonicalCatalogImage src="/catalogo-api/media/second.webp" alt="Segundo" />,
    );
    expect(screen.getByRole("img", { name: "Segundo" })).toHaveAttribute(
      "src",
      "/catalogo-api/media/second.webp",
    );
    expect(screen.queryByText("Imagem indisponível")).not.toBeInTheDocument();
  });

  it("retries a previously failed source after selecting another gallery image", () => {
    const first = "/catalogo-api/media/first.webp";
    const second = "/catalogo-api/media/second.webp";
    const { rerender } = render(
      <CanonicalCatalogImage src={first} alt="Primeiro" />,
    );
    fireEvent.error(screen.getByRole("img", { name: "Primeiro" }));
    expect(screen.getByText("Imagem indisponível")).toBeInTheDocument();

    rerender(<CanonicalCatalogImage src={second} alt="Segundo" />);
    expect(screen.getByRole("img", { name: "Segundo" })).toHaveAttribute(
      "src",
      second,
    );

    rerender(<CanonicalCatalogImage src={first} alt="Primeiro" />);
    expect(screen.getByRole("img", { name: "Primeiro" })).toHaveAttribute(
      "src",
      first,
    );
    expect(screen.queryByText("Imagem indisponível")).not.toBeInTheDocument();
  });

  it("uses an existing category or franchise icon after a broken cover", () => {
    render(
      <CanonicalCatalogImage
        src="/catalogo-api/media/franchise.webp"
        alt="Prévia de franquia"
        fallbackIcon={<span>Ícone da franquia</span>}
        fallbackLabel=""
      />,
    );
    fireEvent.error(screen.getByRole("img", { name: "Prévia de franquia" }));
    expect(screen.getByText("Ícone da franquia")).toBeInTheDocument();
    expect(screen.queryByText("Imagem indisponível")).not.toBeInTheDocument();
  });

  it("falls back to an approved alternate variant only after detail image fails", () => {
    const { container } = render(
      <CanonicalCatalogImage
        src="/catalogo-api/media/model-1/detail.webp"
        fallbackSrc="/catalogo-api/media/model-1/card.webp"
        alt="Escultura"
        loading="eager"
        fetchPriority="high"
      />,
    );
    const primary = screen.getByRole("img", { name: "Escultura" });
    expect(primary).toHaveAttribute("src", "/catalogo-api/media/model-1/detail.webp");
    expect(primary).toHaveAttribute("loading", "eager");
    expect(primary).toHaveAttribute("fetchpriority", "high");
    fireEvent.error(primary);
    const fallback = screen.getByRole("img", { name: "Escultura" });
    expect(fallback).toHaveAttribute("src", "/catalogo-api/media/model-1/card.webp");
    expect(container.querySelectorAll("img")).toHaveLength(1);
    fireEvent.error(fallback);
    expect(screen.queryByRole("img", { name: "Escultura" })).not.toBeInTheDocument();
    expect(screen.getByText("Imagem indisponível")).toBeInTheDocument();
  });

  it("does not retry the same failing variant twice", () => {
    render(
      <CanonicalCatalogImage
        src="/catalogo-api/media/model-1/card.webp"
        fallbackSrc="/catalogo-api/media/model-1/card.webp"
        alt="Miniatura"
        fetchPriority="low"
      />,
    );
    const image = screen.getByRole("img", { name: "Miniatura" });
    expect(image).toHaveAttribute("fetchpriority", "low");
    fireEvent.error(image);
    expect(screen.queryByRole("img", { name: "Miniatura" })).not.toBeInTheDocument();
    expect(screen.getByText("Imagem indisponível")).toBeInTheDocument();
  });

  it("does not render an empty image request when media is absent", () => {
    const { container } = render(
      <CanonicalCatalogImage src={null} alt="" fallbackLabel="Sem prévia" />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("Sem prévia")).toBeInTheDocument();
  });

  it("guards public renders against the save menu and drag", () => {
    render(
      <CanonicalCatalogImage
        src="/catalogo-api/media/model-one/card.webp"
        alt="Escultura protegida"
      />,
    );
    const image = screen.getByRole("img", { name: "Escultura protegida" });
    expect(image).toHaveAttribute("draggable", "false");
    expect(image.className).toContain("[-webkit-user-drag:none]");
    // fireEvent returns false when the handler prevents the default.
    expect(fireEvent.contextMenu(image)).toBe(false);
    expect(fireEvent.dragStart(image)).toBe(false);
  });

  it("leaves the image unguarded when a work surface disables the guard", () => {
    render(
      <CanonicalCatalogImage
        src="/catalogo-api/media/model-one/card.webp"
        alt="Escultura em revisão interna"
        disableSaveGuard
      />,
    );
    const image = screen.getByRole("img", {
      name: "Escultura em revisão interna",
    });
    expect(image).not.toHaveAttribute("draggable", "false");
    expect(image.className).not.toContain("[-webkit-user-drag:none]");
    expect(fireEvent.contextMenu(image)).toBe(true);
    expect(fireEvent.dragStart(image)).toBe(true);
  });
});
