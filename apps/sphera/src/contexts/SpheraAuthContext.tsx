import React, { createContext, useContext, useEffect, useState, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  getCurrentUser,
  clearTokens,
  getToken,
  setTokens,
  logoutFromSphera,
  hydrateTokensFromNativeStorage,
} from '../services/spheraApi'
import { attemptSilentSso } from '@cs/sso'
import { isNativePlatform } from '@cs/mobile'
import { invalidateCache } from '../utils/sessionCache'
import { podcastStore } from '../utils/podcastPlayerStore'

interface SpheraUser {
  id: number
  username: string
  email: string
  first_name?: string
  last_name?: string
  avatar?: string | null
  is_profile_complete?: boolean
}

interface SpheraAuthContextType {
  user: SpheraUser | null
  isAuthenticated: boolean
  isLoading: boolean
  setUser: (u: SpheraUser | null) => void
  logout: () => void
}

const SpheraAuthContext = createContext<SpheraAuthContextType | undefined>(undefined)

// ─── Provider ───────────────────────────────────────────────────
export const SpheraAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient()
  const [user, setUserState] = useState<SpheraUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  // Track whether a concurrent setUser() call (from SSOCatcher or Login) has
  // already set the user so boot() doesn't overwrite with null on error.
  const userSetExternallyRef = useRef(false)

  const setUser = (u: SpheraUser | null) => {
    userSetExternallyRef.current = true
    setUserState(u)
  }

  useEffect(() => {
    const boot = async () => {
      // 0. Inside Capacitor native shell, restore persisted JWT tokens first
      if (isNativePlatform()) {
        await hydrateTokensFromNativeStorage()
      }

      // 1. Check if we already have a Sphera token
      let token = getToken()

      // 2. If not, try silent SSO from CampusSphere (web browsers only — iframes don't work in native WebView)
      if (!token && !isNativePlatform()) {
        try {
          const ssoResult = await attemptSilentSso()
          if (ssoResult) {
            setTokens(ssoResult.access, ssoResult.refresh)
            token = ssoResult.access
          }
        } catch {
          // Silent SSO failed — no big deal, user can login manually
        }
      }

      // Bail out early if a concurrent login (SSOCatcher or Login page) already
      // set the user while we were doing the async SSO probe above.
      if (userSetExternallyRef.current) {
        setIsLoading(false)
        return
      }

      // 3. If we have a token (either existing or from SSO), validate it
      if (token) {
        try {
          const u = await getCurrentUser()
          // Check again: a concurrent login might have completed while we awaited.
          if (!userSetExternallyRef.current) {
            setUserState(u)
          }
        } catch (err: any) {
          // Only clear tokens on genuine authentication errors (401 / 403).
          // Network errors, timeouts, server 5xx, etc. must NOT log the user out —
          // that is what causes the random ejections reported by users.
          const status = Number(err?.status);
          const isAuthError = err?.isAuthError === true || status === 401 || status === 403;
          if (isAuthError) {
            clearTokens()
            invalidateCache()
            queryClient.clear()
            if (!userSetExternallyRef.current) setUserState(null)
          }
          // If it's a network/server error, keep the user logged in — they'll
          // get a proper 401 on their next request and the interceptor will retry.
        }
      }

      setIsLoading(false)
    }

    boot()
  }, [queryClient])

  const logout = () => {
    podcastStore.close()
    clearTokens()
    invalidateCache()
    queryClient.clear()
    setUserState(null)
    userSetExternallyRef.current = false
    void logoutFromSphera().catch(() => undefined)
  }

  return (
    <SpheraAuthContext.Provider value={{
      user, isAuthenticated: !!user, isLoading, setUser, logout,
    }}>
      {children}
    </SpheraAuthContext.Provider>
  )
}

export const useSpheraAuth = () => {
  const ctx = useContext(SpheraAuthContext)
  if (!ctx) throw new Error('useSpheraAuth must be used within SpheraAuthProvider')
  return ctx
}
