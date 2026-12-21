import { describe, it, expect } from "vitest";
import {
  isSafeHttpUrl,
  normalizeSafeHttpUrl,
  isSafeMediaUrl,
  sanitizeCsvCell,
} from "../../src/lib/urlSafety.js";
import {
  createSsoCode,
  consumeSsoCode,
  createWsTicket,
  consumeWsTicket,
} from "../../src/lib/ephemeralTokens.js";

describe("urlSafety helpers", () => {
  it("validates http and https URLs strictly", () => {
    expect(isSafeHttpUrl("https://campussphere.app/events/1")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:5173/test")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeHttpUrl("vbscript:msgbox(1)")).toBe(false);
    expect(isSafeHttpUrl("ftp://evil.com/file")).toBe(false);
    expect(isSafeHttpUrl("not a url")).toBe(false);
  });

  it("normalizes user-supplied external URLs and rejects unsafe schemes", () => {
    expect(normalizeSafeHttpUrl("campussphere.app/events")).toBe("https://campussphere.app/events");
    expect(normalizeSafeHttpUrl("https://example.org/meet")).toBe("https://example.org/meet");
    expect(normalizeSafeHttpUrl("http:evil.com")).toBeNull();
    expect(normalizeSafeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeSafeHttpUrl("data:text/plain,hello")).toBeNull();
    expect(normalizeSafeHttpUrl("vbscript:1")).toBeNull();
    expect(normalizeSafeHttpUrl("")).toBeNull();
    expect(normalizeSafeHttpUrl(null)).toBeNull();
  });

  it("validates safe media URLs and blocks traversal/protocol-relative paths", () => {
    expect(isSafeMediaUrl("https://cdn.campussphere.app/avatar.png")).toBe(true);
    expect(isSafeMediaUrl("/media/uploads/pic.png")).toBe(true);
    expect(isSafeMediaUrl("//evil.com/pic.png")).toBe(false);
    expect(isSafeMediaUrl("/media/../etc/passwd")).toBe(false);
    expect(isSafeMediaUrl("/media\\uploads\\pic.png")).toBe(false);
    expect(isSafeMediaUrl("/not-media/pic.png")).toBe(false);
    expect(isSafeMediaUrl("javascript:alert(1)")).toBe(false);
  });

  it("neutralizes spreadsheet formula prefixes in CSV cells", () => {
    expect(sanitizeCsvCell("=CMD()")).toBe(`"'=CMD()"`);
    expect(sanitizeCsvCell("+1+1")).toBe(`"'+1+1"`);
    expect(sanitizeCsvCell("-2+3")).toBe(`"'-2+3"`);
    expect(sanitizeCsvCell("@SUM(A1)")).toBe(`"'@SUM(A1)"`);
    expect(sanitizeCsvCell("\tfoo")).toBe(`"'\tfoo"`);
    expect(sanitizeCsvCell("\rbar")).toBe(`"'\rbar"`);
    expect(sanitizeCsvCell('Alice "Admin"')).toBe('"Alice ""Admin"""');
    expect(sanitizeCsvCell(null)).toBe('""');
  });
});

describe("ephemeralTokens single-use guarantees", () => {
  it("issues and consumes SSO codes exactly once and rejects empty/bogus values", async () => {
    const code = await createSsoCode(42);
    expect(typeof code).toBe("string");
    expect(code.length).toBeGreaterThanOrEqual(32);

    expect(await consumeSsoCode(code)).toBe(42);
    expect(await consumeSsoCode(code)).toBeNull();
    expect(await consumeSsoCode("")).toBeNull();
    expect(await consumeSsoCode("nonexistent-code")).toBeNull();
  });

  it("issues and consumes WS tickets exactly once and rejects replay", async () => {
    const ticket = await createWsTicket(99);
    expect(typeof ticket).toBe("string");
    expect(ticket.length).toBeGreaterThanOrEqual(32);

    expect(await consumeWsTicket(ticket)).toBe(99);
    expect(await consumeWsTicket(ticket)).toBeNull();
    expect(await consumeWsTicket("   ")).toBeNull();
    expect(await consumeWsTicket("invalid-ticket")).toBeNull();
  });
});
