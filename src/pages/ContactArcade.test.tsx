import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ContactArcade from "./ContactArcade";

const contact = vi.hoisted(() => ({ email: "tonecosstudio@gmail.com" }));
vi.mock("@/config/constants", () => ({
  CONTACT: {
    get CONTACT_EMAIL() {
      return contact.email;
    },
    INSTAGRAM_URL: "https://www.instagram.com/tonecosstudios/",
    DIRECT_URL: "https://ig.me/m/tonecosstudios",
  },
}));
vi.mock("@/components/layouts/Page", () => ({
  Page: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/arcade/ArcadeLayout", () => ({
  ArcadeCard: ({ children }: { children: ReactNode }) => (
    <article>{children}</article>
  ),
  ArcadeCTA: () => null,
  ArcadeHero: () => null,
  ArcadeSectionTitle: ({ children }: { children: ReactNode }) => (
    <h2>{children}</h2>
  ),
}));
vi.mock("@/components/arcade/ArcadeEffects", () => ({
  FloatingParticles: () => null,
}));

function mount() {
  return render(
    <MemoryRouter initialEntries={["/contato"]}>
      <ContactArcade />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  contact.email = "tonecosstudio@gmail.com";
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Tonecos contact channels page", () => {
  it("shows the official Instagram channels with the handle as published", () => {
    mount();
    expect(
      screen.getByRole("heading", { name: "FALE COM A TONART" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "CHAMAR NO INSTAGRAM" }),
    ).toHaveAttribute("href", "https://ig.me/m/tonecosstudios");
    expect(screen.getByRole("link", { name: "@tonecosstudios" })).toHaveAttribute(
      "href",
      "https://www.instagram.com/tonecosstudios/",
    );
  });

  it("shows the email channel only through the CONTACT constant", () => {
    mount();
    expect(screen.getByRole("link", { name: "ENVIAR E-MAIL" })).toHaveAttribute(
      "href",
      expect.stringContaining("mailto:tonecosstudio@gmail.com"),
    );
    expect(screen.getByText("Email Direto")).toBeInTheDocument();
    expect(screen.getByText("tonecosstudio@gmail.com")).toBeInTheDocument();
  });

  it("omits the email channel when the constant is empty", () => {
    contact.email = "";
    mount();
    expect(
      screen.queryByRole("link", { name: "ENVIAR E-MAIL" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Email Direto")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "CHAMAR NO INSTAGRAM" }),
    ).toBeInTheDocument();
  });

  it("never renders the old support form or the profile chat card", () => {
    mount();
    expect(
      screen.queryByPlaceholderText("Seu nome completo"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Enviar Transmissao" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Chat no Perfil")).not.toBeInTheDocument();
  });
});
