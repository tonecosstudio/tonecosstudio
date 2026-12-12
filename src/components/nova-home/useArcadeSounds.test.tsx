import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useArcadeSounds } from "./useArcadeSounds";

function Probe() {
  const sounds = useArcadeSounds();
  return (
    <div>
      <button type="button" onClick={sounds.toggle}>
        {sounds.enabled ? "ligado" : "desligado"}
      </button>
      <button type="button" onClick={() => sounds.play("coin")}>
        tocar
      </button>
    </div>
  );
}

describe("useArcadeSounds", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("starts enabled, toggles on click and on the M key", () => {
    render(<Probe />);
    expect(screen.getByRole("button", { name: "ligado" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ligado" }));
    expect(
      screen.getByRole("button", { name: "desligado" }),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem("tonart-arcade-sound")).toBe("off");
    fireEvent.keyDown(document.body, { key: "m" });
    expect(screen.getByRole("button", { name: "ligado" })).toBeInTheDocument();
  });

  it("plays without an AudioContext in the test environment", () => {
    render(<Probe />);
    expect(() =>
      fireEvent.click(screen.getByRole("button", { name: "tocar" })),
    ).not.toThrow();
  });
});
