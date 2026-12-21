import { describe, it, expect } from "vitest";
import {
  sanitizeGroupMessage,
  sanitizeGroupName,
  sanitizeText,
} from "@/lib/utils/sanitize";
import { sanitizeHTML, sanitizeURL } from "@/lib/security/input-sanitizer";

// Reescrito na correção do estágio 11 (arbitragem SITE-COVERAGE-ARBITRAGEM):
// sanitizeHtml/sanitizeUrl/sanitizeProfile de @/lib/utils/sanitize foram
// apagadas na Onda B4 (95d08cc). Os equivalentes vivos são sanitizeHTML e
// sanitizeURL de @/lib/security/input-sanitizer (contratos próprios:
// sanitizeURL lança em protocolo proibido e normaliza a URL).
// sanitizeProfile não tem equivalente vivo — o describe dela foi
// aposentado ao fim deste arquivo.

describe("XSS Protection - Group Messages", () => {
  it("should remove script tags from messages", () => {
    const dirty = 'Hello <script>alert("XSS")</script> world';
    const clean = sanitizeGroupMessage(dirty);
    expect(clean).toBe("Hello  world");
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("alert");
  });

  it("should remove img onerror from messages", () => {
    const dirty = "Hello <img src=x onerror=\"alert('XSS')\">";
    const clean = sanitizeGroupMessage(dirty);
    expect(clean).toBe("Hello ");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("alert");
  });

  it("should remove iframe tags", () => {
    const dirty = "Hello <iframe src=\"javascript:alert('XSS')\"></iframe>";
    const clean = sanitizeGroupMessage(dirty);
    expect(clean).toBe("Hello ");
    expect(clean).not.toContain("<iframe>");
  });

  it("should remove svg onload", () => {
    const dirty = "Hello <svg onload=\"alert('XSS')\"></svg>";
    const clean = sanitizeGroupMessage(dirty);
    expect(clean).toBe("Hello ");
    expect(clean).not.toContain("onload");
  });

  it("should allow safe formatting tags", () => {
    const dirty = "Hello <b>bold</b> and <i>italic</i> and <em>emphasis</em>";
    const clean = sanitizeGroupMessage(dirty);
    expect(clean).toContain("<b>bold</b>");
    expect(clean).toContain("<i>italic</i>");
    expect(clean).toContain("<em>emphasis</em>");
  });

  it("should allow br tags", () => {
    const dirty = "Line 1<br>Line 2";
    const clean = sanitizeGroupMessage(dirty);
    expect(clean).toContain("<br>");
  });

  it("should remove dangerous attributes from allowed tags", () => {
    const dirty = "<b onclick=\"alert('XSS')\">Click me</b>";
    const clean = sanitizeGroupMessage(dirty);
    expect(clean).toContain("<b>Click me</b>");
    expect(clean).not.toContain("onclick");
  });

  it("should handle empty input", () => {
    expect(sanitizeGroupMessage("")).toBe("");
    expect(sanitizeGroupMessage(null as unknown as string)).toBe("");
    expect(sanitizeGroupMessage(undefined as unknown as string)).toBe("");
  });

  it("should handle nested malicious tags", () => {
    const dirty = '<b><script>alert("XSS")</script>Bold</b>';
    const clean = sanitizeGroupMessage(dirty);
    expect(clean).toContain("<b>");
    expect(clean).toContain("Bold");
    expect(clean).not.toContain("<script>");
  });
});

describe("XSS Protection - Group Names", () => {
  it("should remove all HTML from group names", () => {
    const dirty = 'Group <script>alert("XSS")</script>';
    const clean = sanitizeGroupName(dirty);
    expect(clean).toBe("Group ");
    expect(clean).not.toContain("<");
    expect(clean).not.toContain(">");
  });

  it("should remove formatting tags from group names", () => {
    const dirty = "Group <b>Name</b>";
    const clean = sanitizeGroupName(dirty);
    expect(clean).toBe("Group Name");
    expect(clean).not.toContain("<b>");
  });

  it("should handle special characters", () => {
    const dirty = "Group & Company <> Test";
    const clean = sanitizeGroupName(dirty);
    expect(clean).toContain("Group");
    expect(clean).toContain("Company");
  });
});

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

describe("XSS Protection - Text", () => {
  it("should remove all HTML tags", () => {
    const dirty = 'Hello <b>world</b> <script>alert("XSS")</script>';
    const clean = sanitizeText(dirty);
    expect(clean).toBe("Hello world ");
    expect(clean).not.toContain("<");
    expect(clean).not.toContain(">");
  });

  it("should handle entities", () => {
    const dirty = "Hello &lt;world&gt;";
    const clean = sanitizeText(dirty);
    expect(clean).toContain("Hello");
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

describe("XSS Protection - Edge Cases", () => {
  it("should handle very long input", () => {
    const dirty = "<script>" + "A".repeat(10000) + "</script>";
    const clean = sanitizeText(dirty);
    expect(clean).not.toContain("<script>");
    expect(clean.length).toBeLessThan(dirty.length);
  });

  it("should handle unicode characters", () => {
    const dirty = 'Hello 世界 <script>alert("XSS")</script>';
    const clean = sanitizeText(dirty);
    expect(clean).toContain("世界");
    expect(clean).not.toContain("<script>");
  });

  it("should handle emoji", () => {
    const dirty = 'Hello 👋 <script>alert("XSS")</script>';
    const clean = sanitizeText(dirty);
    expect(clean).toContain("👋");
    expect(clean).not.toContain("<script>");
  });

  it("should handle malformed HTML", () => {
    const dirty = "<b>Bold <i>Italic</b></i>";
    const clean = sanitizeGroupMessage(dirty);
    expect(clean).not.toContain("<script>");
  });

  it("should handle case variations", () => {
    const dirty = '<SCRIPT>alert("XSS")</SCRIPT>';
    const clean = sanitizeText(dirty);
    expect(clean).not.toContain("SCRIPT");
    expect(clean).not.toContain("alert");
  });

  it("should handle encoded scripts", () => {
    const dirty = '&lt;script&gt;alert("XSS")&lt;/script&gt;';
    const clean = sanitizeText(dirty);
    // Encoded entities are safe - they won't execute as scripts
    // DOMPurify preserves them as text, which is correct behavior
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("</script>");
  });
});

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
      const clean = sanitizeText(payload);
      expect(clean).not.toContain("alert");
      expect(clean).not.toContain("javascript:");
      expect(clean).not.toContain("onerror");
      expect(clean).not.toContain("onload");
      expect(clean).not.toContain("onfocus");
      expect(clean).not.toContain("onstart");
    });
  });
});
