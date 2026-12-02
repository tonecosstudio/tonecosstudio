import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { NavLink } from "./NavLink";

describe("NavLink compatibility wrapper", () => {
  it("applies base and active classes only to the active route", () => {
    render(
      <MemoryRouter initialEntries={["/current"]}>
        <NavLink
          to="/current"
          className="base-link"
          activeClassName="active-link"
          pendingClassName="pending-link"
        >
          Current
        </NavLink>
        <NavLink
          to="/other"
          className="base-link"
          activeClassName="active-link"
          pendingClassName="pending-link"
        >
          Other
        </NavLink>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Current" })).toHaveClass(
      "base-link",
      "active-link",
    );
    expect(screen.getByRole("link", { name: "Current" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Current" })).not.toHaveClass(
      "pending-link",
    );

    expect(screen.getByRole("link", { name: "Other" })).toHaveClass(
      "base-link",
    );
    expect(screen.getByRole("link", { name: "Other" })).not.toHaveClass(
      "active-link",
      "pending-link",
    );
    expect(screen.getByRole("link", { name: "Other" })).not.toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("forwards its ref to the underlying anchor", () => {
    const ref = createRef<HTMLAnchorElement>();

    render(
      <MemoryRouter>
        <NavLink ref={ref} to="/destination">
          Destination
        </NavLink>
      </MemoryRouter>,
    );

    expect(ref.current).toBe(screen.getByRole("link", { name: "Destination" }));
    expect(ref.current).toHaveAttribute("href", "/destination");
  });
});
