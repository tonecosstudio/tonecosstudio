import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FallbackNotice } from "./FallbackNotice";

describe("FallbackNotice", () => {
  it("warns that the values are local and temporary", () => {
    render(<FallbackNotice />);
    expect(
      screen.getByText(/Fonte temporária: valores locais/),
    ).toBeInTheDocument();
  });
});
