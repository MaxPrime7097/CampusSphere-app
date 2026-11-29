import React, { useEffect } from "react";
import { Spinner as Loader2 } from "@phosphor-icons/react";
import { SPHERA_ORIGINS, isLocalHostname } from "@cs/sso";
import { createSsoCode } from "@/services/api";

export function SpheraSSORedirect() {
  useEffect(() => {
    let cancelled = false;
    const redirect = async () => {
      const envUrl = (import.meta.env.VITE_SPHERA_STANDALONE_URL as string)?.trim();
      const isLocal = isLocalHostname(window.location.hostname);
      const baseUrl = (envUrl || (isLocal ? "http://localhost:5174" : SPHERA_ORIGINS[0])).replace(/\/$/, "");

      const accessToken = localStorage.getItem("access") || localStorage.getItem("access_token");
      if (!accessToken) {
        window.location.replace(`${baseUrl}/app`);
        return;
      }

      try {
        const code = await createSsoCode();
        if (cancelled) return;
        window.location.replace(`${baseUrl}/app?sso_code=${encodeURIComponent(code)}`);
      } catch {
        if (!cancelled) {
          window.location.replace(`${baseUrl}/app`);
        }
      }
    };

    void redirect();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-[#ff9800]" />
      <p className="text-muted-foreground font-medium">Connexion automatique à Sphera en cours...</p>
    </div>
  );
}
