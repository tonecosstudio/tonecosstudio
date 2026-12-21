import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  catalogImageSaveGuardClassName,
  catalogImageSaveGuardProps,
} from "./catalog-image-save-guard";

describe("catalogImageSaveGuardProps", () => {
  it("blocks the context menu and drag on a guarded image", () => {
    render(
      <img
        src="/catalogo-api/media/model-one/card.webp"
        alt="Modelo protegido"
        {...catalogImageSaveGuardProps}
        className={catalogImageSaveGuardClassName}
      />,
    );
    const image = screen.getByRole("img", { name: "Modelo protegido" });
    expect(image).toHaveAttribute("draggable", "false");
    expect(image.className).toContain("[-webkit-user-drag:none]");
    // fireEvent returns false when the handler prevents the default.
    expect(fireEvent.contextMenu(image)).toBe(false);
    expect(fireEvent.dragStart(image)).toBe(false);
  });

  it("leaves an unguarded image untouched", () => {
    render(<img src="/nova-home/hero.webp" alt="Arte do site" />);
    const image = screen.getByRole("img", { name: "Arte do site" });
    expect(image).not.toHaveAttribute("draggable", "false");
    expect(fireEvent.contextMenu(image)).toBe(true);
    expect(fireEvent.dragStart(image)).toBe(true);
  });
});
