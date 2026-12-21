import { afterEach, describe, expect, it, vi } from "vitest";
import { createSingleFlightRefresh, getApiBase, translateApiError } from "./client";

describe("@cs/api-client getApiBase", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("prefers explicit envApiUrl override when supplied", () => {
    vi.stubGlobal("window", { location: { hostname: "campussphere.app" } });
    expect(getApiBase("https://staging-api.campussphere.app")).toBe(
      "https://staging-api.campussphere.app",
    );
  });

  it("resolves production CampusSphere and Vercel domains to api.campussphere.app", () => {
    for (const hostname of [
      "campussphere.app",
      "www.campussphere.app",
      "sphera.campussphere.app",
      "campus-preview-123.vercel.app",
    ]) {
      vi.stubGlobal("window", { location: { hostname } });
      expect(getApiBase()).toBe("https://api.campussphere.app");
    }
  });

  it("maps non-backend Render preview hosts to the Render backend and falls back locally", () => {
    vi.stubGlobal("window", { location: { hostname: "campussphere-web.onrender.com" } });
    expect(getApiBase()).toBe("https://campus-sphere-backend-dyfu.onrender.com");

    vi.stubGlobal("window", { location: { hostname: "cs-backend.onrender.com" } });
    expect(getApiBase()).toBe("http://127.0.0.1:3000");

    vi.stubGlobal("window", { location: { hostname: "localhost" } });
    expect(getApiBase()).toBe("http://127.0.0.1:3000");

    vi.stubGlobal("window", undefined);
    expect(getApiBase()).toBe("http://127.0.0.1:3000");
  });
});

describe("@cs/api-client createSingleFlightRefresh", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("deduplicates concurrent refreshOnce calls into a single POST and persists rotated tokens", async () => {
    let resolveFetch!: (value: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const setTokens = vi.fn();
    const controller = createSingleFlightRefresh({
      getApiBase: () => "https://api.campussphere.app/",
      getRefreshToken: () => "refresh-old",
      setTokens,
    });

    const p1 = controller.refreshOnce();
    const p2 = controller.refreshOnce();
    const p3 = controller.refreshOnce();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("https://api.campussphere.app/api/auth/refresh/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: "refresh-old" }),
      credentials: "include",
    });

    resolveFetch(
      new Response(JSON.stringify({ access: "access-new", refresh: "refresh-rotated" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(Promise.all([p1, p2, p3])).resolves.toEqual([
      "access-new",
      "access-new",
      "access-new",
    ]);
    expect(setTokens).toHaveBeenCalledTimes(1);
    expect(setTokens).toHaveBeenCalledWith("access-new", "refresh-rotated");

    // Once settled, a subsequent call starts a fresh refresh request
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ access: "access-third" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await expect(controller.refreshOnce()).resolves.toBe("access-third");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(setTokens).toHaveBeenLastCalledWith("access-third", "refresh-old");
  });

  it("returns null immediately without fetching when no refresh token is stored", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const controller = createSingleFlightRefresh({
      getApiBase: () => "https://api.campussphere.app",
      getRefreshToken: () => null,
      setTokens: vi.fn(),
    });

    await expect(controller.refreshOnce()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns null without overwriting tokens on 401/403 and TEMPORARY_ERROR on 503 or network outage", async () => {
    const setTokens = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const controller = createSingleFlightRefresh({
      getApiBase: () => "https://api.campussphere.app",
      getRefreshToken: () => "refresh-1",
      setTokens,
    });

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(controller.refreshOnce()).resolves.toBeNull();

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(controller.refreshOnce()).resolves.toBeNull();

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(controller.refreshOnce()).resolves.toBe("TEMPORARY_ERROR");

    fetchMock.mockRejectedValueOnce(new TypeError("NetworkError"));
    await expect(controller.refreshOnce()).resolves.toBe("TEMPORARY_ERROR");

    expect(setTokens).not.toHaveBeenCalled();
  });
});

describe("@cs/api-client translateApiError", () => {
  it("translates rate-limit, quota, upload, AI outage, auth, not-found, and fallback HTTP errors", () => {
    expect(translateApiError(null, 429)).toContain("Limite de requêtes atteinte");
    expect(translateApiError({ error: "rate_limit" }, 429)).toContain("Trop de requêtes envoyées");
    expect(translateApiError({ message: "weekly_limit_reached" }, 429)).toContain(
      "Limite hebdomadaire atteinte",
    );
    expect(translateApiError({ detail: "insufficient_quota" }, 429)).toContain("Quota insuffisant");
    expect(translateApiError({}, 413)).toContain("20 Mo maximum");
    expect(translateApiError({}, 415)).toContain("PDF, DOCX et TXT");
    expect(translateApiError({ error: "ai_providers_failed" }, 503)).toContain(
      "temporairement saturé",
    );
    expect(translateApiError({}, 401)).toBe("Session expirée. Veuillez vous reconnecter.");
    expect(translateApiError({}, 403)).toBe("Vous n'avez pas l'autorisation d'effectuer cette action.");
    expect(translateApiError({}, 404)).toBe("L'élément demandé est introuvable.");
    expect(translateApiError({}, 500)).toBe("Erreur serveur (500). Veuillez réessayer.");
    expect(translateApiError({ detail: "Erreur précise" }, 500)).toBe("Erreur précise");
  });
});
