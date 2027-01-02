import { describe, it, expect } from "vitest";
import { sanitizeHTML, sanitizeURL } from "@/lib/security/input-sanitizer";

// Reescrito na correção do estágio 11 (arbitragem SITE-COVERAGE-ARBITRAGEM):
// sanitizeHtml/sanitizeUrl/sanitizeProfile de @/lib/utils/sanitize foram
// apagadas na Onda B4 (95d08cc). Os equivalentes vivos são sanitizeHTML e
// sanitizeURL de @/lib/security/input-sanitizer (contratos próprios:
// sanitizeURL lança em protocolo proibido e normaliza a URL).
// sanitizeProfile não tem equivalente vivo — o describe dela foi
// aposentado ao fim deste arquivo.

describe("XSS Protection - URLs", () => {
  // Contrato vivo de sanitizeURL: protocolo proibido e entrada vazia
  // LANÇAM ValidationError (fail-closed); URL válida volta normalizada.
  it("should block javascript: URIs", () => {
    expect(() => sanitizeURL('javascript:alert("XSS")')).toThrow();
  });

  it("should block data: URIs", () => {
    expect(() =>
      sanitizeURL('data:text/html,<script>alert("XSS")</script>'),
    ).toThrow();
  });

  it("should block vbscript: URIs", () => {
    expect(() => sanitizeURL('vbscript:msgbox("XSS")')).toThrow();
  });

  it("should allow https URLs", () => {
    expect(sanitizeURL("https://example.com")).toBe("https://example.com/");
  });

  it("should allow http URLs", () => {
    expect(sanitizeURL("http://example.com")).toBe("http://example.com/");
  });

  it("should handle empty URLs", () => {
    expect(() => sanitizeURL("")).toThrow();
    expect(() => sanitizeURL(null as unknown as string)).toThrow();
  });
});

describe("XSS Protection - HTML", () => {
  it("should allow safe HTML with links", () => {
    const dirty = '<p>Hello <a href="https://example.com">world</a></p>';
    const clean = sanitizeHTML(dirty);
    expect(clean).toContain("<p>");
    expect(clean).toContain('<a href="https://example.com">');
    expect(clean).toContain("world");
  });

  it("should remove dangerous link attributes", () => {
    const dirty =
      '<a href="https://example.com" onclick="alert(\'XSS\')">Click</a>';
    const clean = sanitizeHTML(dirty);
    expect(clean).toContain('href="https://example.com"');
    expect(clean).not.toContain("onclick");
  });

  it("should block javascript: in links", () => {
    const dirty = "<a href=\"javascript:alert('XSS')\">Click</a>";
    const clean = sanitizeHTML(dirty);
    expect(clean).not.toContain("javascript:");
  });
});

// APOSENTADO (Onda B4, 95d08cc): o describe "XSS Protection - Profile
// Data" cobria sanitizeProfile, apagada na B4 sem equivalente vivo — não
// há sanitização de objeto de perfil no cliente atual. Os campos seguem
// sanitizados individualmente pelas funções vivas provadas acima e em
// sanitize.test.ts (sanitizeText para texto puro, sanitizeHTML para bio
// com formatação).

describe("XSS Protection - Real World Payloads", () => {
  const xssPayloads = [
    "<script>alert(String.fromCharCode(88,83,83))</script>",
    "<img src=x onerror=alert(1)>",
    "<svg/onload=alert(1)>",
    '<iframe src="javascript:alert(1)">',
    "<body onload=alert(1)>",
    "<input onfocus=alert(1) autofocus>",
    "<select onfocus=alert(1) autofocus>",
    "<textarea onfocus=alert(1) autofocus>",
    "<marquee onstart=alert(1)>",
    '<div style="background:url(javascript:alert(1))">',
  ];

  xssPayloads.forEach((payload, index) => {
    it(`should block XSS payload ${index + 1}`, () => {
      const clean = sanitizeHTML(payload);
      expect(clean).not.toContain("alert");
      expect(clean).not.toContain("javascript:");
      expect(clean).not.toContain("onerror");
      expect(clean).not.toContain("onload");
      expect(clean).not.toContain("onfocus");
      expect(clean).not.toContain("onstart");
    });
  });
});
