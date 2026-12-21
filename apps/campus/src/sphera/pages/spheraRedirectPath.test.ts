// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isSafeRelativePath, resolveSpheraTargetPath } from "./spheraRedirectPath";

describe("spheraRedirectPath", () => {
  it("validates relative paths against scheme/protocol-relative and backslash tricks", () => {
    expect(isSafeRelativePath("/sessions/123")).toBe(true);
    expect(isSafeRelativePath("/app?tab=quiz")).toBe(true);
    expect(isSafeRelativePath("//evil.com/phish")).toBe(false);
    expect(isSafeRelativePath("/\\evil.com")).toBe(false);
    expect(isSafeRelativePath("https://evil.com")).toBe(false);
    expect(isSafeRelativePath("")).toBe(false);
    expect(isSafeRelativePath(null)).toBe(false);
  });

  it("maps legacy /study-sessions/:id and /sphera/* deep links safely", () => {
    expect(resolveSpheraTargetPath("/study-sessions/abc-123", "", "abc-123")).toBe(
      "/sessions/abc-123",
    );
    expect(resolveSpheraTargetPath("/study-sessions/a/b", "", "a/b")).toBe("/sessions/a%2Fb");

    expect(resolveSpheraTargetPath("/sphera", "")).toBe("/app");
    expect(resolveSpheraTargetPath("/sphera/sso", "")).toBe("/app");
    expect(resolveSpheraTargetPath("/study-sessions", "")).toBe("/app");

    expect(resolveSpheraTargetPath("/sphera/sso", "?next=%2Fsessions%2F42%3Ftab%3Dquiz")).toBe(
      "/sessions/42?tab=quiz",
    );
    expect(resolveSpheraTargetPath("/sphera/sessions/abc", "?tab=quiz")).toBe(
      "/sessions/abc?tab=quiz",
    );
    expect(resolveSpheraTargetPath("/sphera/annales/42", "")).toBe("/annales/42");
    expect(resolveSpheraTargetPath("/sphera/plan", "")).toBe("/plan");
    expect(
      resolveSpheraTargetPath("/sphera/open-resource", "?resource_id=42&intent=workspace"),
    ).toBe("/open-resource?resource_id=42&intent=workspace");
  });

  it("neutralizes open-redirect payloads via ?next= or /sphera/* subpaths", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)"]) {
      expect(resolveSpheraTargetPath("/sphera/sso", `?next=${encodeURIComponent(bad)}`)).toBe(
        "/app",
      );
    }

    expect(resolveSpheraTargetPath("/sphera//evil.com", "")).toBe("/app");
    expect(resolveSpheraTargetPath("/sphera/\\evil.com", "")).toBe("/app");
    expect(resolveSpheraTargetPath("/unknown", "")).toBe("/app");
  });
});
