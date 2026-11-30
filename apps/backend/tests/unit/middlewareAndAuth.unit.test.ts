import { describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { bearerToken, issueAccessToken, issueTokenPair, verifyToken } from "../../src/lib/jwt.js";
import { extractMentionHandles } from "../../src/lib/mentions.js";
import { getWeekStartDate } from "../../src/lib/weekHelper.js";
import { ApiError } from "../../src/lib/errors.js";
import { env } from "../../src/config/env.js";
import { appendSlash, noStore } from "../../src/middleware/trailingSlash.js";
import { errorHandler, notFoundHandler } from "../../src/middleware/errorHandler.js";

function createMockResponse() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: unknown;
  let redirectStatus: number | null = null;
  let redirectTarget: string | null = null;

  const res = {
    headersSent: false,
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      jsonBody = payload;
      return res;
    },
    redirect(codeOrUrl: number | string, maybeUrl?: string) {
      if (typeof codeOrUrl === "number") {
        redirectStatus = codeOrUrl;
        redirectTarget = maybeUrl ?? null;
      } else {
        redirectStatus = 302;
        redirectTarget = codeOrUrl;
      }
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name] = value;
      return res;
    },
  };

  return {
    res: res as unknown as Response,
    getStatus: () => statusCode,
    getJson: () => jsonBody as Record<string, unknown>,
    getHeaders: () => headers,
    getRedirect: () => ({ status: redirectStatus, target: redirectTarget }),
  };
}

describe("JWT issuing & verification (lib/jwt)", () => {
  it("issues valid access and refresh pairs and enforces expected token_type", () => {
    const pair = issueTokenPair(123);
    const accessClaims = verifyToken(pair.accessToken, "access");
    const refreshClaims = verifyToken(pair.refreshToken, "refresh");

    expect(accessClaims.user_id).toBe(123);
    expect(accessClaims.sub).toBe("123");
    expect(accessClaims.token_type).toBe("access");
    expect(typeof accessClaims.jti).toBe("string");

    expect(refreshClaims.user_id).toBe(123);
    expect(refreshClaims.token_type).toBe("refresh");

    // Cross-type token misuse must fail
    expect(() => verifyToken(pair.refreshToken, "access")).toThrowError(ApiError);
    expect(() => verifyToken(pair.accessToken, "refresh")).toThrowError(ApiError);
    expect(() => verifyToken(issueAccessToken(456), "refresh")).toThrowError(ApiError);
  });

  it("rejects malformed or tampered tokens and parses Bearer headers case-insensitively", () => {
    const token = issueAccessToken(77);
    expect(() => verifyToken(`${token}tampered`, "access")).toThrowError(ApiError);
    expect(() => verifyToken("not.a.jwt", "access")).toThrowError(ApiError);

    expect(bearerToken(undefined)).toBeNull();
    expect(bearerToken("Basic abc123")).toBeNull();
    expect(bearerToken("Bearer ")).toBeNull();
    expect(bearerToken("Bearer  abc.def.ghi")).toBeNull();
    expect(bearerToken("bearer my-token-value")).toBe("my-token-value");
    expect(bearerToken("Bearer abc.def.ghi")).toBe("abc.def.ghi");
  });
});

describe("extractMentionHandles (lib/mentions)", () => {
  it("extracts lowercase unique handles supporting dots, underscores, hyphens, and length bounds", () => {
    const handles = extractMentionHandles(
      "Salut @Alice.Martin, @alice.martin et @Bob_99-dev ! Ignore @ab (trop court) et regarde @charlie_42 !",
    );
    expect(handles).toEqual(["alice.martin", "bob_99-dev", "charlie_42"]);
    expect(extractMentionHandles("aucun arobase ici")).toEqual([]);
  });
});

describe("getWeekStartDate (lib/weekHelper)", () => {
  it("returns local Monday 00:00:00.000 including Sunday rollover across month boundaries", () => {
    // Wed Nov 4, 2026 -> Mon Nov 2, 2026
    const wed = getWeekStartDate(new Date(2026, 10, 4, 16, 45, 12, 500));
    expect(wed.getFullYear()).toBe(2026);
    expect(wed.getMonth()).toBe(10);
    expect(wed.getDate()).toBe(2);
    expect(wed.getDay()).toBe(1);
    expect(wed.getHours()).toBe(0);
    expect(wed.getMinutes()).toBe(0);
    expect(wed.getSeconds()).toBe(0);
    expect(wed.getMilliseconds()).toBe(0);

    // Sun Nov 1, 2026 -> Mon Oct 26, 2026 (rolls back 6 days across month boundary)
    const sun = getWeekStartDate(new Date(2026, 10, 1, 23, 59, 0));
    expect(sun.getFullYear()).toBe(2026);
    expect(sun.getMonth()).toBe(9);
    expect(sun.getDate()).toBe(26);
    expect(sun.getDay()).toBe(1);
  });
});

describe("trailingSlash & cache middlewares", () => {
  it("redirects slashless API paths with HTTP 308 while preserving query strings and ignoring files", () => {
    const next = vi.fn() as unknown as NextFunction;

    const canonical = createMockResponse();
    appendSlash({ originalUrl: "/api/events/?page=2" } as Request, canonical.res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(canonical.getRedirect().status).toBeNull();

    const asset = createMockResponse();
    appendSlash({ originalUrl: "/assets/app.js" } as Request, asset.res, next);
    expect(next).toHaveBeenCalledTimes(2);
    expect(asset.getRedirect().status).toBeNull();

    const slashless = createMockResponse();
    appendSlash({ originalUrl: "/api/events?page=2" } as Request, slashless.res, next);
    expect(slashless.getRedirect()).toEqual({ status: 308, target: "/api/events/?page=2" });
  });

  it("applies method- and auth-appropriate Cache-Control directives in noStore", () => {
    const next = vi.fn() as unknown as NextFunction;

    const postMock = createMockResponse();
    noStore({ method: "POST", header: () => undefined } as unknown as Request, postMock.res, next);
    expect(postMock.getHeaders()["Cache-Control"]).toBe("no-store");

    const authGetMock = createMockResponse();
    noStore(
      { method: "GET", header: (h: string) => (h === "authorization" ? "Bearer x" : undefined) } as unknown as Request,
      authGetMock.res,
      next,
    );
    expect(authGetMock.getHeaders()["Cache-Control"]).toBe("private, no-cache");

    const anonGetMock = createMockResponse();
    noStore({ method: "GET", header: () => undefined } as unknown as Request, anonGetMock.res, next);
    expect(anonGetMock.getHeaders()["Cache-Control"]).toBe("no-cache");
  });
});

describe("errorHandler & notFoundHandler", () => {
  it("renders standard 404 envelope on unknown routes", () => {
    const mock = createMockResponse();
    notFoundHandler({ method: "GET", path: "/api/missing/" } as Request, mock.res);

    expect(mock.getStatus()).toBe(404);
    expect(mock.getJson()).toMatchObject({
      success: false,
      code: "not_found",
      error: "Not found.",
      detail: "No route matches GET /api/missing/",
    });
    expect(typeof mock.getJson().timestamp).toBe("string");
  });

  it("maps ApiError, ZodError, malformed JSON SyntaxError, AllProvidersFailedError, and unknown errors", () => {
    const next = vi.fn() as unknown as NextFunction;
    const baseReq = { method: "POST", originalUrl: "/api/test/", requestId: "req-123" } as Request;

    // ApiError
    const apiMock = createMockResponse();
    errorHandler(
      new ApiError(403, "Forbidden", { code: "custom_forbidden", detail: "Scope missing" }),
      baseReq,
      apiMock.res,
      next,
    );
    expect(apiMock.getStatus()).toBe(403);
    expect(apiMock.getJson()).toMatchObject({
      success: false,
      error: "Forbidden",
      code: "custom_forbidden",
      detail: "Scope missing",
    });

    // ZodError -> 400 + field_errors
    const zodMock = createMockResponse();
    const parsed = z.object({ email: z.string().email() }).safeParse({ email: "bad" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      errorHandler(parsed.error, baseReq, zodMock.res, next);
    }
    expect(zodMock.getStatus()).toBe(400);
    expect(zodMock.getJson()).toMatchObject({
      success: false,
      code: "bad_request",
      field_errors: { email: expect.any(Array) },
    });

    // Malformed JSON SyntaxError -> 400
    const jsonMock = createMockResponse();
    errorHandler(Object.assign(new SyntaxError("Unexpected token"), { body: "{bad" }), baseReq, jsonMock.res, next);
    expect(jsonMock.getStatus()).toBe(400);
    expect(jsonMock.getJson()).toMatchObject({
      success: false,
      error: "Malformed JSON body.",
      code: "bad_request",
    });

    // AllProvidersFailedError -> 503 with request_id (and attempts only in debug)
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const aiMock = createMockResponse();
    errorHandler(
      Object.assign(new Error("Providers down"), {
        name: "AllProvidersFailedError",
        attempts: [{ provider: "bedrock", error: "timeout" }],
      }),
      baseReq,
      aiMock.res,
      next,
    );
    expect(aiMock.getStatus()).toBe(503);
    expect(aiMock.getJson()).toMatchObject({
      success: false,
      code: "ai_providers_failed",
      request_id: "req-123",
    });
    if (env.debug) {
      expect(aiMock.getJson()).toHaveProperty("attempts");
    } else {
      expect(aiMock.getJson()).not.toHaveProperty("attempts");
    }

    // Unexpected unhandled error -> 500
    const errMock = createMockResponse();
    errorHandler(new Error("boom"), baseReq, errMock.res, next);
    consoleSpy.mockRestore();

    expect(errMock.getStatus()).toBe(500);
    expect(errMock.getJson()).toMatchObject({
      success: false,
      error: "An unexpected error occurred.",
      code: "internal_error",
      request_id: "req-123",
    });
  });
});
