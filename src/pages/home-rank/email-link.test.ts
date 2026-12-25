import { describe, expect, it } from "vitest";
import { emailLinkReturn } from "./email-link";

describe("volta do link de confirmação", () => {
  it("reconhece confirmação, link usado e visita comum", () => {
    expect(emailLinkReturn("?next=%2Fminha-conta&code=abc")).toBe("confirmed");
    expect(emailLinkReturn("?error=access_denied&error_code=otp_expired")).toBe(
      "used",
    );
    expect(
      emailLinkReturn("", "#error=access_denied&error_code=otp_expired"),
    ).toBe("used");
    expect(emailLinkReturn("?depois=%2Fcolecoes", "#topo")).toBeNull();
  });
});
