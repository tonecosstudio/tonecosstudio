import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { CatalogCopyLink, catalogModelShareUrl } from "./CatalogCopyLink";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("catalog model sharing", () => {
  it("builds a first-party URL from the canonical model slug", () => {
    expect(catalogModelShareUrl("animal-original")).toBe(
      window.location.origin + "/modelos/animal-original",
    );
    expect(catalogModelShareUrl("modelo com espaço")).toBe(
      window.location.origin + "/modelos/modelo%20com%20espa%C3%A7o",
    );
    expect(() => catalogModelShareUrl("")).toThrow(
      "invalid_catalog_model_slug",
    );
  });

  it("copies the product link and explains how to share it on Instagram", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const clipboardDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      render(<CatalogCopyLink slug="animal-original" />);
      fireEvent.click(
        screen.getByRole("button", { name: "Copiar link para Instagram" }),
      );
      await waitFor(() =>
        expect(writeText).toHaveBeenCalledWith(
          window.location.origin + "/modelos/animal-original",
        ),
      );
      expect(
        await screen.findByText(
          "Pronto! Cole o link no Direct ou no adesivo de link dos Stories.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", {
          name: "Link copiado para compartilhar no Instagram",
        }),
      ).toBeInTheDocument();
    } finally {
      if (clipboardDescriptor) {
        Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("uses the fallback copy path when the Clipboard API is unavailable", async () => {
    const clipboardDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const execCommand = vi.fn().mockReturnValue(true);
    const execCommandDescriptor = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: execCommand,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });

    try {
      render(<CatalogCopyLink slug="animal-original" />);
      fireEvent.click(
        screen.getByRole("button", { name: "Copiar link para Instagram" }),
      );
      await screen.findByText(
        "Pronto! Cole o link no Direct ou no adesivo de link dos Stories.",
      );
      expect(execCommand).toHaveBeenCalledWith("copy");
    } finally {
      if (clipboardDescriptor) {
        Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
      if (execCommandDescriptor) {
        Object.defineProperty(document, "execCommand", execCommandDescriptor);
      } else {
        Reflect.deleteProperty(document, "execCommand");
      }
    }
  });
});
