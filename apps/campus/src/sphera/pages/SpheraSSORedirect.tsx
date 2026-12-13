import { useEffect } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Spinner as Loader2 } from "@phosphor-icons/react";
import { isNativePlatform, openExternalUrl } from "@cs/mobile";
import { SPHERA_ORIGINS, isLocalHostname } from "@cs/sso";
import { createSsoCode, getAccessToken } from "@/services/api";
import { resolveSpheraTargetPath } from "./spheraRedirectPath";

export function SpheraSSORedirect() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ id?: string }>();

  useEffect(() => {
    let cancelled = false;
    const redirect = async () => {
      const envUrl = (import.meta.env.VITE_SPHERA_STANDALONE_URL as string)?.trim();
      const native = isNativePlatform();
      const isLocal = !native && isLocalHostname(window.location.hostname);
      const baseUrl = (envUrl || (isLocal ? "http://localhost:5174" : SPHERA_ORIGINS[0])).replace(/\/$/, "");

      const targetPath = resolveSpheraTargetPath(location.pathname, location.search, params.id);
      const baseOrigin = new URL(`${baseUrl}/`).origin;
      const targetUrl = new URL(targetPath, `${baseUrl}/`);
      const safeTargetUrl =
        targetUrl.origin === baseOrigin ? targetUrl : new URL("/app", `${baseUrl}/`);

      const openTarget = async (urlStr: string) => {
        if (native) {
          // Prefer Android App Link handoff so an installed Sphera APK intercepts
          // `https://sphera.campussphere.app/...?sso_code=...` natively without re-login.
          await openExternalUrl(urlStr, { preferAppLinkHandoff: true });
          if (!cancelled) {
            navigate("/home", { replace: true });
          }
          return;
        }
        window.location.replace(urlStr);
      };

      const accessToken =
        getAccessToken() || localStorage.getItem("access") || localStorage.getItem("access_token");
      if (!accessToken) {
        await openTarget(safeTargetUrl.toString());
        return;
      }

      try {
        const code = await createSsoCode();
        if (cancelled) return;
        safeTargetUrl.searchParams.set("sso_code", code);
        await openTarget(safeTargetUrl.toString());
      } catch {
        if (!cancelled) {
          await openTarget(safeTargetUrl.toString());
        }
      }
    };

    void redirect();
    return () => {
      cancelled = true;
    };
  }, [location.pathname, location.search, navigate, params.id]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-[#ff9800]" />
      <p className="text-muted-foreground font-medium">Connexion automatique à Sphera en cours...</p>
    </div>
  );
}
