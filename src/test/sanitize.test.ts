/** Limpeza de entradas contra XSS. */

import { describe, it, expect } from "vitest";
import {
  sanitizeHTML,
  sanitizeURL,
  sanitizePhoneNumber,
} from "@/lib/security/input-sanitizer";

describe("Sanitization Service", () => {
  describe("sanitizeHTML", () => {
    it("should allow safe HTML tags", () => {
      const input = "<p>Hello <strong>World</strong></p>";
      const output = sanitizeHTML(input);

      expect(output).toContain("<p>");
      expect(output).toContain("<strong>");
      expect(output).toContain("Hello");
      expect(output).toContain("World");
    });

    it("should remove script tags", () => {
      const input = '<p>Hello</p><script>alert("XSS")</script>';
      const output = sanitizeHTML(input);

      expect(output).not.toContain("<script>");
      expect(output).not.toContain("alert");
      expect(output).toContain("Hello");
    });

    it("should remove event handlers", () => {
      const input = "<p onclick=\"alert('XSS')\">Click me</p>";
      const output = sanitizeHTML(input);

      expect(output).not.toContain("onclick");
      expect(output).not.toContain("alert");
      expect(output).toContain("Click me");
    });

    it("should remove javascript: URLs", () => {
      const input = "<a href=\"javascript:alert('XSS')\">Link</a>";
      const output = sanitizeHTML(input);

      expect(output).not.toContain("javascript:");
      expect(output).toContain("Link");
    });

    it("should handle empty input", () => {
      expect(sanitizeHTML("")).toBe("");
      expect(sanitizeHTML(null as unknown as string)).toBe("");
      expect(sanitizeHTML(undefined as unknown as string)).toBe("");
    });
  });

  describe("sanitizeURL", () => {
    // Contrato vivo: URL perigosa ou vazia LANÇA ValidationError
    // (fail-closed) em vez de retornar '' como a função apagada fazia.
    it("should allow safe URLs", () => {
      const input = "https://example.com/page";
      const output = sanitizeURL(input);

      expect(output).toBe(input);
    });

    it("should remove javascript: protocol", () => {
      expect(() => sanitizeURL('javascript:alert("XSS")')).toThrow();
    });

    it("should remove data: protocol", () => {
      expect(() =>
        sanitizeURL('data:text/html,<script>alert("XSS")</script>'),
      ).toThrow();
    });

    it("should remove vbscript: protocol", () => {
      expect(() => sanitizeURL('vbscript:msgbox("XSS")')).toThrow();
    });

    it("should handle empty input", () => {
      expect(() => sanitizeURL("")).toThrow();
    });
  });

  describe("sanitizePhoneNumber", () => {
    // Contrato vivo: formato brasileiro local (10–11 dígitos), retorna só
    // os dígitos e LANÇA para entrada inválida/vazia. O formato
    // internacional com DDI (+55) é rejeitado por esse contrato — a
    // função apagada o aceitava; a divergência fica registrada aqui.
    it("should allow valid phone numbers", () => {
      const output = sanitizePhoneNumber("(71) 99999-9999");

      expect(output).toBe("71999999999");
      expect(output).toContain("71");
      expect(output).toContain("99999");
    });

    it("should remove invalid characters", () => {
      const output = sanitizePhoneNumber("(71) 99999-9999 ext.");

      expect(output).toBe("71999999999");
      expect(output).not.toContain("ext");
      expect(output).not.toContain(".");
    });

    it("should reject international format outside the local contract", () => {
      expect(() => sanitizePhoneNumber("+55 71 99999-9999")).toThrow();
    });

    it("should handle empty input", () => {
      expect(() => sanitizePhoneNumber("")).toThrow();
      expect(() => sanitizePhoneNumber(null as unknown as string)).toThrow();
    });
  });

  describe("XSS Attack Vectors", () => {
    const xssVectors = [
      '<script>alert("XSS")</script>',
      '<img src=x onerror=alert("XSS")>',
      '<svg onload=alert("XSS")>',
      "<iframe src=\"javascript:alert('XSS')\">",
      '<body onload=alert("XSS")>',
      '<input onfocus=alert("XSS") autofocus>',
      '<select onfocus=alert("XSS") autofocus>',
      '<textarea onfocus=alert("XSS") autofocus>',
      '<marquee onstart=alert("XSS")>',
      "<div style=\"background:url(javascript:alert('XSS'))\">",
    ];

    xssVectors.forEach((vector, index) => {
      it(`should block XSS vector ${index + 1}`, () => {
        const output = sanitizeHTML(vector);

        expect(output).not.toContain("alert");
        expect(output).not.toContain("javascript:");
        expect(output).not.toContain("onerror");
        expect(output).not.toContain("onload");
        expect(output).not.toContain("onfocus");
        expect(output).not.toContain("onstart");
      });
    });
  });
});
