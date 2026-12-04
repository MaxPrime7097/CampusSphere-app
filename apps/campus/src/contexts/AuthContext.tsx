import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getCurrentUser, logoutUser as apiLogout, supabaseSignOut, exchangeSupabaseToken } from "@/services/api";
import { supabase } from "@/lib/supabase";
import {
  clearTokens,
  getAccessToken,
  getAccountType,
  normalizeUser,
  setAccountType,
  setTokens,
} from "@/services/api/client";
import { resetUnreadCounts } from "@/hooks/useUnreadCounts";
import type { UserProfile } from "@/types";

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (userData: UserProfile, tokens: { access: string; refresh: string }) => void;
  switchToPartnerSession: (
    partnerUser: UserProfile | null,
    tokens: { accessToken: string; refreshToken?: string }
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function isPartnerProfile(u: UserProfile | null | undefined): boolean {
  if (!u) return false;
  return Boolean(
    u.isPartner ||
      u.is_partner ||
      (u.role || "").toLowerCase() === "impact_partner"
  );
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUserState] = useState<UserProfile | null>(() => {
    try {
      const cached = localStorage.getItem("cs_user");
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState(true);

  const setUser = useCallback((u: UserProfile | null) => {
    setUserState(u);
    try {
      if (u) {
        localStorage.setItem("cs_user", JSON.stringify(u));
      } else {
        localStorage.removeItem("cs_user");
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshUser = useCallback(async () => {
    let token = getAccessToken();
    const isPartnerSession = getAccountType() === "partner";

    // 1. If no local token and NOT a partner session, attempt to recover from Supabase session
    if (!token && !isPartnerSession) {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          const exchangeRes = await exchangeSupabaseToken(session.access_token);
          if (exchangeRes?.data?.tokens?.accessToken) {
            token = exchangeRes.data.tokens.accessToken;
          }
        }
      } catch (err) {
        console.error("Supabase session restore error:", err);
      }
    }

    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    // 2. Fetch current actor (student or partner) with token
    try {
      let userData = await getCurrentUser(token);

      // Only fallback to Supabase if NOT an active partner session
      if (!userData && !isPartnerSession && getAccountType() !== "partner") {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            const exchangeRes = await exchangeSupabaseToken(session.access_token);
            const newToken = exchangeRes?.data?.tokens?.accessToken;
            if (newToken) {
              userData = await getCurrentUser(newToken);
            }
          }
        } catch {
          // ignore
        }
      }

      if (userData) {
        setAccountType(isPartnerProfile(userData) ? "partner" : "user");
        setUser(userData);
      }
    } catch (error: unknown) {
      console.warn("Auth initialization error:", error);
      let recovered = false;

      if (!isPartnerSession && getAccountType() !== "partner") {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            const exchangeRes = await exchangeSupabaseToken(session.access_token);
            const newToken = exchangeRes?.data?.tokens?.accessToken;
            if (newToken) {
              const userData = await getCurrentUser(newToken);
              if (userData) {
                setAccountType("user");
                setUser(userData);
                recovered = true;
              }
            }
          }
        } catch {
          // ignore
        }
      }

      if (!recovered) {
        // ONLY clear user if the backend explicitly returned a 401 or 403 authentication error!
        const status = Number(
          (error as { status?: number; statusCode?: number } | null)?.status ||
            (error as { status?: number; statusCode?: number } | null)?.statusCode
        );
        const isAuthError = status === 401 || status === 403;
        if (isAuthError) {
          setUser(null);
          clearTokens();
          queryClient.clear();
          resetUnreadCounts();
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, [queryClient, setUser]);

  useEffect(() => {
    refreshUser();

    // Keep student session active on Supabase auth state changes,
    // but NEVER let a Supabase background event overwrite an active Impact Partner session.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (typeof window !== "undefined" && window.location.pathname === "/reset-password") {
        return;
      }
      if (getAccountType() === "partner") {
        return;
      }
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        if (session?.access_token) {
          try {
            await exchangeSupabaseToken(session.access_token);
            if (getAccountType() === "partner") return;
            const userData = await getCurrentUser();
            if (userData) {
              setAccountType(isPartnerProfile(userData) ? "partner" : "user");
              setUser(userData);
            }
          } catch (e) {
            console.error("Auth state change error:", e);
          }
        }
      }
      // Note: do NOT clear tokens on Supabase "SIGNED_OUT" event!
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [refreshUser, setUser]);

  const login = useCallback((userData: UserProfile, tokens: { access: string; refresh: string }) => {
    setAccountType(isPartnerProfile(userData) ? "partner" : "user");
    setTokens(tokens.access, tokens.refresh);
    setUser(userData);
  }, [setUser]);

  const switchToPartnerSession = useCallback(
    async (
      partnerUser: UserProfile | null,
      tokens: { accessToken: string; refreshToken?: string }
    ): Promise<void> => {
      // Mark partner mode BEFORE clearing local Supabase session so any queued listener ignores events
      setAccountType("partner");
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // Non-blocking: local Supabase cleanup only
      }
      setTokens(tokens.accessToken, tokens.refreshToken ?? null);
      queryClient.clear();
      resetUnreadCounts();
      const normalized = partnerUser ? normalizeUser(partnerUser) : null;
      if (normalized) {
        setUser(normalized);
      } else {
        const fetched = await getCurrentUser(tokens.accessToken);
        setUser(fetched);
      }
    },
    [queryClient, setUser]
  );

  const logout = useCallback(async (): Promise<void> => {
    resetUnreadCounts();
    try {
      await Promise.allSettled([
        apiLogout(),
        supabaseSignOut(),
      ]);
    } finally {
      setUser(null);
      clearTokens();
      queryClient.clear();
      resetUnreadCounts();
    }
  }, [queryClient, setUser]);

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      isAuthenticated: !!user,
      isLoading,
      login,
      switchToPartnerSession,
      logout,
      refreshUser,
    }),
    [user, isLoading, login, switchToPartnerSession, logout, refreshUser],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
