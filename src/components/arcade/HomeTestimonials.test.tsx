import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HomeTestimonials } from "./HomeTestimonials";

describe("HomeTestimonials", () => {
  it("shows the first approved testimonial with its counter", () => {
    render(<HomeTestimonials />);
    expect(
      screen.getByText(/Recebi a peça e gostei muito do trabalho de vcs/),
    ).toBeInTheDocument();
    expect(screen.getByText("1 / 5")).toBeInTheDocument();
    expect(screen.getByText("Depoimento de cliente")).toBeInTheDocument();
  });

  it("advances and goes back through the testimonials", () => {
    render(<HomeTestimonials />);
    fireEvent.click(screen.getByRole("button", { name: "Próximo depoimento" }));
    expect(screen.getByText(/Ficaram perfeitos/)).toBeInTheDocument();
    expect(screen.getByText("2 / 5")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Ir para o depoimento 3" }),
    );
    expect(screen.getByText(/Esse veio 100%/)).toBeInTheDocument();
    expect(screen.getByText("Jeferson")).toBeInTheDocument();
    expect(screen.getByText("3 / 5")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Depoimento anterior" }),
    );
    expect(screen.getByText("2 / 5")).toBeInTheDocument();
  });

  it("renders nothing without approved testimonials", () => {
    const { container } = render(<HomeTestimonials testimonials={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
