import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_BASE_URL,
  ApiRequestError,
  apiFetch,
  fetchWithAuthRefresh,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "./client";

describe("campus services/api/client auth refresh", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("deduplicates concurrent 401 refresh requests and stores rotated tokens without overwriting", async () => {
    setTokens("expired-access", "refresh-v1");

    let resolveRefresh!: (res: Response) => void;
    const refreshDeferred = new Promise<Response>((resolve) => {
      resolveRefresh = resolve;
    });

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/auth/refresh/")) {
        return refreshDeferred;
      }

      const headers = new Headers(init?.headers);
      const auth = headers.get("Authorization");
      if (auth === "Bearer access-v2") {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: true, url }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }

      return Promise.resolve(new Response(JSON.stringify({ error: "expired" }), { status: 401 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const reqA = fetchWithAuthRefresh(`${API_BASE_URL}/api/resources/1/download/`);
    const reqB = fetchWithAuthRefresh(`${API_BASE_URL}/api/events/2/attendees/export/`);

    await vi.waitFor(() => {
      const refreshCalls = fetchMock.mock.calls.filter(([u]) =>
        String(u).endsWith("/api/auth/refresh/"),
      );
      expect(refreshCalls).toHaveLength(1);
    });

    resolveRefresh(
      new Response(JSON.stringify({ access: "access-v2", refresh: "refresh-v2" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const [resA, resB] = await Promise.all([reqA, reqB]);
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    expect(getAccessToken()).toBe("access-v2");
    expect(getRefreshToken()).toBe("refresh-v2");

    // 2 initial 401s + 1 shared refresh POST + 2 retried requests
    expect(fetchMock).toHaveBeenCalledTimes(5);
    const initialHeaders = fetchMock.mock.calls[0]?.[1];
    expect(initialHeaders?.credentials).toBe("include");
  });

  it("keeps stored tokens intact when apiFetch hits a TEMPORARY_ERROR during refresh", async () => {
    setTokens("expired-access", "refresh-keep");

    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/auth/refresh/")) {
        return Promise.resolve(new Response(null, { status: 503 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ error: "expired" }), { status: 401 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("api/users/me/")).rejects.toMatchObject({
      name: "ApiRequestError",
      status: 401,
    });
    expect(getAccessToken()).toBe("expired-access");
    expect(getRefreshToken()).toBe("refresh-keep");
  });

  it("clears stored tokens when apiFetch receives a definitive 401 on refresh", async () => {
    setTokens("expired-access", "refresh-revoked");

    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/auth/refresh/")) {
        return Promise.resolve(new Response(null, { status: 401 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ detail: "Token revoked" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    let thrown: unknown;
    try {
      await apiFetch("api/users/me/");
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(ApiRequestError);
    expect(getAccessToken()).toBeUndefined();
    expect(getRefreshToken()).toBeUndefined();
  });
});
