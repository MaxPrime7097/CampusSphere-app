// @vitest-environment node
import { describe, expect, it } from "vitest";
import { sanitizeHref, sanitizeNextRedirect } from "./urlSafety";

describe("urlSafety", () => {
  it("validates sanitizeNextRedirect for internal paths and rejects open redirects", () => {
    expect(sanitizeNextRedirect("/messages/abc?tab=1#bottom")).toBe("/messages/abc?tab=1#bottom");
    expect(sanitizeNextRedirect("  /spheres/42  ")).toBe("/spheres/42");
    expect(sanitizeNextRedirect("/")).toBe("/");

    expect(sanitizeNextRedirect("//evil.com/phish")).toBe("/");
    expect(sanitizeNextRedirect("https://evil.com/phish")).toBe("/");
    expect(sanitizeNextRedirect("/\\evil.com")).toBe("/");
    expect(sanitizeNextRedirect("javascript:alert(1)")).toBe("/");
    expect(sanitizeNextRedirect("/login")).toBe("/");
    expect(sanitizeNextRedirect("/register")).toBe("/");
    expect(sanitizeNextRedirect("/feed\nX-Injected: 1")).toBe("/");
    expect(sanitizeNextRedirect("")).toBe("/");
    expect(sanitizeNextRedirect(null)).toBe("/");
    expect(sanitizeNextRedirect(undefined, "/home")).toBe("/home");
  });

  it("blocks scriptable schemes in sanitizeHref while allowing safe links", () => {
    expect(sanitizeHref("https://campussphere.app/events/1")).toBe("https://campussphere.app/events/1");
    expect(sanitizeHref("mailto:support@campussphere.app")).toBe("mailto:support@campussphere.app");
    expect(sanitizeHref("/events/1")).toBe("/events/1");
    expect(sanitizeHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeHref("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeHref("//evil.com")).toBeNull();
  });
});
