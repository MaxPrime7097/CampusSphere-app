import { describe, it, expect } from "vitest";
import { validateProductionConfig, type ProductionConfigInput } from "../../src/config/env.js";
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

function baseProdConfig(overrides: Partial<ProductionConfigInput> = {}): ProductionConfigInput {
  return {
    isProduction: true,
    debug: false,
    port: 3000,
    secretKey: "prod-strong-secret-key",
    databaseUrl: "postgresql://user:pass@db.example.com:5432/campussphere",
    redisUrl: "redis://redis:6379",
    singleInstance: false,
    rateLimitsEnabled: true,
    storage: {
      useS3: true,
      bucket: "cs-bucket",
      accessKeyId: "AKIAEXAMPLE",
      secretAccessKey: "secret-key",
    },
    supabase: {
      url: "https://example.supabase.co",
      jwtSecret: "",
      serviceRoleKey: "service-role-key",
    },
    ...overrides,
  };
}

describe("validateProductionConfig (OPS-012)", () => {
  it("accepts a complete valid production config and JWKS-only Supabase setup", () => {
    expect(validateProductionConfig(baseProdConfig())).toEqual([]);
    expect(
      validateProductionConfig(
        baseProdConfig({
          supabase: { url: "https://example.supabase.co", jwtSecret: "", serviceRoleKey: "" },
        }),
      ),
    ).toEqual([]);
  });

  it("skips production checks when isProduction is false", () => {
    expect(
      validateProductionConfig(
        baseProdConfig({
          isProduction: false,
          debug: true,
          secretKey: "dev-insecure",
          databaseUrl: "",
        }),
      ),
    ).toEqual([]);
  });

  it("flags insecure defaults, missing core services, and invalid Supabase URLs", () => {
    const problems = validateProductionConfig(
      baseProdConfig({
        secretKey: "dev-insecure-secret",
        databaseUrl: "   ",
        port: 70000,
        debug: true,
        redisUrl: null,
        singleInstance: false,
        rateLimitsEnabled: false,
        storage: { useS3: true, bucket: "", accessKeyId: "", secretAccessKey: "" },
        supabase: { url: "", jwtSecret: "hs256-secret", serviceRoleKey: "" },
      }),
    );

    expect(problems).toContain("SECRET_KEY is still the development default");
    expect(problems).toContain("DATABASE_URL must be set in production");
    expect(problems).toContain("PORT must be a valid TCP port (1-65535)");
    expect(problems).toContain("DEBUG must be false in production");
    expect(problems).toContain("AWS_STORAGE_BUCKET_NAME must be set when USE_S3=true");
    expect(problems).toContain("AWS_ACCESS_KEY_ID must be set when USE_S3=true");
    expect(problems).toContain("AWS_SECRET_ACCESS_KEY must be set when USE_S3=true");
    expect(problems).toContain(
      "SUPABASE_URL must be set when SUPABASE_JWT_SECRET or SUPABASE_SERVICE_ROLE_KEY is configured",
    );
    expect(problems.some((m) => m.startsWith("REDIS_URL is required in production"))).toBe(true);
    expect(problems).toContain("DISABLE_RATE_LIMITS must not be set in production");

    const badUrl = validateProductionConfig(
      baseProdConfig({
        storage: { useS3: false, bucket: "", accessKeyId: "", secretAccessKey: "" },
        supabase: { url: "http://insecure.supabase.co", jwtSecret: "", serviceRoleKey: "" },
      }),
    );
    expect(badUrl).toContain("USE_S3 must be true in production — local disk is ephemeral");
    expect(badUrl).toContain("SUPABASE_URL must be a valid https:// URL in production");
  });
});
