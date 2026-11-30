import { describe, it, expect } from "vitest";
import { sanitizeRequestId } from "../../src/lib/logger.js";
import { generateAnnalePdfHtml, generateFichePdfHtml } from "../../src/services/pdf/templates.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe("sanitizeRequestId (OPS-007)", () => {
  it("preserves safe ASCII request IDs and replaces invalid values with a UUID", () => {
    expect(sanitizeRequestId("req-abc_123.xyz")).toBe("req-abc_123.xyz");
    expect(sanitizeRequestId("a".repeat(64))).toBe("a".repeat(64));

    expect(sanitizeRequestId(undefined)).toMatch(UUID_REGEX);
    expect(sanitizeRequestId("invalid header\r\nX-Inject: 1")).toMatch(UUID_REGEX);
    expect(sanitizeRequestId("bad id spaces")).toMatch(UUID_REGEX);
    expect(sanitizeRequestId("x".repeat(65))).toMatch(UUID_REGEX);
  });
});

describe("PDF templates offline & inline KaTeX CSS (SEC-014 / OPS-011)", () => {
  it("renders fiche HTML with inlined KaTeX styles and zero external asset URLs", () => {
    const { html } = generateFichePdfHtml(
      {
        titre: "Algorithmes $O(n \\log n)$",
        resume: "Synthèse mathématique $\\frac{a}{b}$",
        points_cles: ["Diviser pour régner"],
      },
      "cours.pdf",
    );

    expect(html).toContain(".katex");
    expect(html).toContain("data:font/woff2;base64,");
    expect(html).not.toContain("https://cdn.jsdelivr.net");
    expect(html).not.toContain("https://fonts.googleapis.com");
    expect(html).not.toContain("url(fonts/");
    expect(html).not.toMatch(/<link\b/i);
  });

  it("renders annale HTML with inlined KaTeX styles and zero external asset URLs", () => {
    const { html } = generateAnnalePdfHtml(
      {
        titre: "Annale Analyse 2025",
        sections: [
          {
            titre: "Exercice 1",
            questions: [{ question: "Calculer $\\sqrt{16}$", reponse: "$4$" }],
          },
        ],
      },
      "sujet.pdf",
    );

    expect(html).toContain(".katex");
    expect(html).toContain("data:font/woff2;base64,");
    expect(html).not.toContain("https://cdn.jsdelivr.net");
    expect(html).not.toContain("https://fonts.googleapis.com");
    expect(html).not.toContain("url(fonts/");
    expect(html).not.toMatch(/<link\b/i);
  });
});
