import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ApprovedTestimonial } from "@/services/content/approved-testimonials";
import { LandingDeliveries } from "./LandingDeliveries";

describe("LandingDeliveries", () => {
  it("shows the stats, the delivery cards and the closing CTAs", () => {
    render(<LandingDeliveries />);
    expect(
      screen.getByRole("heading", { name: /Já chegou na prateleira/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("150+")).toBeInTheDocument();
    expect(screen.getByText("Peças entregues")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText("Feitas e pintadas à mão")).toBeInTheDocument();
    expect(screen.getByText("Envio para todo o Brasil")).toBeInTheDocument();
    // Os títulos são os h3 dos cartões: o nome da peça também aparece no
    // carrossel (slide sem nome exibe a peça), então a busca é por heading.
    for (const title of [
      "Diorama Wolverine vs Dentes-de-Sabre",
      "Hulk gigante · escala 1/4",
      "ThunderCats · os vilões",
      "Kratos 1/6 · 37 cm",
      "O Senhor dos Anéis",
      "Mulher-Hulk",
      "Flash",
      "Sauron",
      "Coleção de terror",
      "Prateleira do cliente",
    ]) {
      expect(
        screen.getByRole("heading", { name: title }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByRole("link", { name: "Ver o destaque Entregues" }),
    ).toHaveAttribute(
      "href",
      "https://www.instagram.com/stories/highlights/18050955766528330/",
    );
    expect(
      screen.getByRole("link", { name: "Pedir a minha" }),
    ).toHaveAttribute("href", "https://ig.me/m/tonecosstudios");
  });

  it("retires the Morpheus card (decision 4.2 of the F3 sheet)", () => {
    render(<LandingDeliveries />);
    expect(screen.queryByText("Morpheus e outros")).not.toBeInTheDocument();
    expect(screen.queryByText(/não foi feito pela Tonecos/)).not.toBeInTheDocument();
  });

  it("aligns the Kratos card quote with the manifest (decision 4.1)", () => {
    render(<LandingDeliveries />);
    // A frase do manifesto aparece duas vezes: no cartão do Kratos e no
    // slide do carrossel (Jeferson, Kratos) — fonte única por peça.
    expect(screen.getAllByText("“Esse veio 100%”")).toHaveLength(2);
    expect(screen.queryByText(/ficou top demais/)).not.toBeInTheDocument();
  });

  it("navigates the testimonial carousel with first-name only", () => {
    const testimonials: ApprovedTestimonial[] = [
      { name: null, piece: "Peça A", quote: "Frase um" },
      { name: "Maria", piece: "Peça B", quote: "Frase dois" },
    ];
    render(<LandingDeliveries testimonials={testimonials} />);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(screen.getByText("Depoimento de cliente")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Próximo depoimento" }),
    );
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    expect(screen.getByText("Maria")).toBeInTheDocument();
    expect(screen.getByText("Peça B")).toBeInTheDocument();
  });

  it("renders nothing when the manifest is empty (fail-closed)", () => {
    const { container } = render(<LandingDeliveries testimonials={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
