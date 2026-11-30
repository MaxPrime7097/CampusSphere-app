import { useEffect } from "react";
import { useLocation, useParams } from "react-router-dom";
import { Spinner as Loader2 } from "@phosphor-icons/react";
import { SPHERA_ORIGINS, isLocalHostname } from "@cs/sso";
import { createSsoCode, getAccessToken } from "@/services/api";

function isSafeRelativePath(path: string | null): path is string {
  return Boolean(path && path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\"));
}

function resolveSpheraTargetPath(pathname: string, search: string, sessionId?: string): string {
  if (pathname.startsWith("/study-sessions/") && sessionId) {
    return `/sessions/${encodeURIComponent(sessionId)}`;
  }

  if (pathname === "/sphera/sso" || pathname === "/sphera" || pathname === "/study-sessions") {
    const nextParam = new URLSearchParams(search).get("next");
    return isSafeRelativePath(nextParam) ? nextParam : "/app";
  }

  if (pathname.startsWith("/sphera/")) {
    const subpath = pathname.slice("/sphera".length);
    if (!subpath || subpath === "/" || subpath === "/sso" || !isSafeRelativePath(subpath)) {
      return "/app";
    }
    return `${subpath}${search}`;
  }

  return "/app";
}

export function SpheraSSORedirect() {
  const location = useLocation();
  const params = useParams<{ id?: string }>();

  useEffect(() => {
    let cancelled = false;
    const redirect = async () => {
      const envUrl = (import.meta.env.VITE_SPHERA_STANDALONE_URL as string)?.trim();
      const isLocal = isLocalHostname(window.location.hostname);
      const baseUrl = (envUrl || (isLocal ? "http://localhost:5174" : SPHERA_ORIGINS[0])).replace(/\/$/, "");

      const targetPath = resolveSpheraTargetPath(location.pathname, location.search, params.id);
      const baseOrigin = new URL(`${baseUrl}/`).origin;
      const targetUrl = new URL(targetPath, `${baseUrl}/`);
      const safeTargetUrl =
        targetUrl.origin === baseOrigin ? targetUrl : new URL("/app", `${baseUrl}/`);

      const accessToken =
        getAccessToken() || localStorage.getItem("access") || localStorage.getItem("access_token");
      if (!accessToken) {
        window.location.replace(safeTargetUrl.toString());
        return;
      }

      try {
        const code = await createSsoCode();
        if (cancelled) return;
        safeTargetUrl.searchParams.set("sso_code", code);
        window.location.replace(safeTargetUrl.toString());
      } catch {
        if (!cancelled) {
          window.location.replace(safeTargetUrl.toString());
        }
      }
    };

    void redirect();
    return () => {
      cancelled = true;
    };
  }, [location.pathname, location.search, params.id]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-[#ff9800]" />
      <p className="text-muted-foreground font-medium">Connexion automatique à Sphera en cours...</p>
    </div>
  );
}
