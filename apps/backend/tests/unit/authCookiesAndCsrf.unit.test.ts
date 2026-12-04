import { describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";
import { env } from "../../src/config/env.js";
import { ApiError } from "../../src/lib/errors.js";
import {
  clearAuthCookies,
  getAccessTokenCookie,
  getRefreshTokenCookie,
  parseCookies,
  setAuthCookies,
} from "../../src/lib/authCookies.js";
import { csrfOriginGuard } from "../../src/middleware/csrfOrigin.js";
import { noStore } from "../../src/middleware/trailingSlash.js";

function createMockReq(options: {
  method?: string;
  headers?: Record<string, string | undefined>;
} = {}): Request {
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(options.headers ?? {})) {
    if (v !== undefined) normalized[k.toLowerCase()] = v;
  }
  return {
    method: options.method ?? "GET",
    headers: normalized,
    header(name: string) {
      return normalized[name.toLowerCase()];
    },
  } as unknown as Request;
}

function createCookieMockRes() {
  const setCalls: Array<{ name: string; value: string; options: Record<string, unknown> }> = [];
  const clearCalls: Array<{ name: string; options: Record<string, unknown> }> = [];
  const headers: Record<string, string> = {};

  const res = {
    cookie(name: string, value: string, options: Record<string, unknown>) {
      setCalls.push({ name, value, options });
      return res;
    },
    clearCookie(name: string, options: Record<string, unknown>) {
      clearCalls.push({ name, options });
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name] = value;
      return res;
    },
  };

  return {
    res: res as unknown as Response,
    setCalls,
    clearCalls,
    headers,
  };
}

describe("parseCookies & cookie extraction (lib/authCookies)", () => {
  it("parses multiple cookies, preserves '=' inside JWT/base64 values, and tolerates malformed encodings", () => {
    const parsed = parseCookies(
      'foo=bar=baz==; cs_access=jwt.part1.part2%3D%3D; bad=%E0%A4%A; cs_access=second-ignored; quoted="hello"',
    );
    expect(parsed).toEqual({
      foo: "bar=baz==",
      cs_access: "jwt.part1.part2==",
      bad: "%E0%A4%A",
      quoted: "hello",
    });
    expect(parseCookies(undefined)).toEqual({});
    expect(parseCookies("")).toEqual({});
  });

  it("extracts access and refresh tokens from request cookies", () => {
    const req = createMockReq({
      headers: {
        cookie: `${env.authCookies.accessCookieName}=access-123; ${env.authCookies.refreshCookieName}=refresh-456`,
      },
    });
    expect(getAccessTokenCookie(req)).toBe("access-123");
    expect(getRefreshTokenCookie(req)).toBe("refresh-456");

    const emptyReq = createMockReq();
    expect(getAccessTokenCookie(emptyReq)).toBeNull();
    expect(getRefreshTokenCookie(emptyReq)).toBeNull();
  });

  it("sets and clears HttpOnly auth cookies with matching attributes", () => {
    const mockRes = createCookieMockRes();
    setAuthCookies(mockRes.res, { accessToken: "acc.tok", refreshToken: "ref.tok" });

    expect(mockRes.setCalls).toHaveLength(2);
    expect(mockRes.setCalls[0]).toMatchObject({
      name: env.authCookies.accessCookieName,
      value: "acc.tok",
      options: {
        httpOnly: true,
        path: "/api",
        sameSite: env.authCookies.sameSite,
        maxAge: env.jwt.accessTtlSeconds * 1000,
      },
    });
    expect(mockRes.setCalls[1]).toMatchObject({
      name: env.authCookies.refreshCookieName,
      value: "ref.tok",
      options: {
        httpOnly: true,
        path: "/api",
        sameSite: env.authCookies.sameSite,
        maxAge: env.jwt.refreshTtlSeconds * 1000,
      },
    });

    clearAuthCookies(mockRes.res);
    expect(mockRes.clearCalls).toEqual([
      {
        name: env.authCookies.accessCookieName,
        options: expect.objectContaining({
          httpOnly: true,
          path: "/api",
          sameSite: env.authCookies.sameSite,
        }),
      },
      {
        name: env.authCookies.refreshCookieName,
        options: expect.objectContaining({
          httpOnly: true,
          path: "/api",
          sameSite: env.authCookies.sameSite,
        }),
      },
    ]);
  });
});

describe("csrfOriginGuard middleware", () => {
  it("allows safe methods, Bearer-authenticated mutations, and anonymous un-cookied mutations", () => {
    const cookieHeader = `${env.authCookies.accessCookieName}=tok`;

    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      const next = vi.fn() as unknown as NextFunction;
      csrfOriginGuard(createMockReq({ method, headers: { cookie: cookieHeader } }), {} as Response, next);
      expect(next).toHaveBeenCalledTimes(1);
    }

    const bearerNext = vi.fn() as unknown as NextFunction;
    csrfOriginGuard(
      createMockReq({ method: "POST", headers: { authorization: "Bearer abc", cookie: cookieHeader } }),
      {} as Response,
      bearerNext,
    );
    expect(bearerNext).toHaveBeenCalledTimes(1);

    const noCookieNext = vi.fn() as unknown as NextFunction;
    csrfOriginGuard(createMockReq({ method: "POST" }), {} as Response, noCookieNext);
    expect(noCookieNext).toHaveBeenCalledTimes(1);
  });

  it("allows cookie-authenticated mutations from allowed origins, allowed referer, or matching host", () => {
    const cookieHeader = `${env.authCookies.accessCookieName}=tok`;

    const originNext = vi.fn() as unknown as NextFunction;
    csrfOriginGuard(
      createMockReq({
        method: "POST",
        headers: { cookie: cookieHeader, origin: "https://campussphere.app" },
      }),
      {} as Response,
      originNext,
    );
    expect(originNext).toHaveBeenCalledTimes(1);

    const spheraOriginNext = vi.fn() as unknown as NextFunction;
    csrfOriginGuard(
      createMockReq({
        method: "PATCH",
        headers: { cookie: cookieHeader, origin: "https://sphera.campussphere.app" },
      }),
      {} as Response,
      spheraOriginNext,
    );
    expect(spheraOriginNext).toHaveBeenCalledTimes(1);

    const refererNext = vi.fn() as unknown as NextFunction;
    csrfOriginGuard(
      createMockReq({
        method: "DELETE",
        headers: { cookie: cookieHeader, referer: "https://campussphere.app/settings" },
      }),
      {} as Response,
      refererNext,
    );
    expect(refererNext).toHaveBeenCalledTimes(1);

    const sameHostNext = vi.fn() as unknown as NextFunction;
    csrfOriginGuard(
      createMockReq({
        method: "POST",
        headers: { cookie: cookieHeader, origin: "https://api.staging.example", host: "api.staging.example" },
      }),
      {} as Response,
      sameHostNext,
    );
    expect(sameHostNext).toHaveBeenCalledTimes(1);
  });

  it("rejects cookie-authenticated mutations with cross-site Sec-Fetch-Site, untrusted origin, or missing origin/referer", () => {
    const cookieHeader = `${env.authCookies.refreshCookieName}=ref`;
    const next = vi.fn() as unknown as NextFunction;

    const cases: Array<Record<string, string>> = [
      { cookie: cookieHeader, "sec-fetch-site": "cross-site", origin: "https://campussphere.app" },
      { cookie: cookieHeader, origin: "https://evil.example" },
      { cookie: cookieHeader, referer: "https://evil.example/phish" },
      { cookie: cookieHeader },
    ];

    for (const headers of cases) {
      let caught: unknown;
      try {
        csrfOriginGuard(createMockReq({ method: "POST", headers }), {} as Response, next);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).status).toBe(403);
      expect((caught as ApiError).code).toBe("csrf_rejected");
    }
    expect(next).not.toHaveBeenCalled();
  });

  it("sets Cache-Control: private, no-cache for GET requests carrying an auth cookie without Bearer", () => {
    const next = vi.fn() as unknown as NextFunction;
    const mockRes = createCookieMockRes();
    noStore(
      createMockReq({
        method: "GET",
        headers: { cookie: `${env.authCookies.accessCookieName}=tok` },
      }),
      mockRes.res,
      next,
    );
    expect(mockRes.headers["Cache-Control"]).toBe("private, no-cache");
    expect(next).toHaveBeenCalledTimes(1);
  });
});
