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
import { clearGrowthCache } from '../utils/growthAttribution'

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

const CACHED_USER_KEY = 'sphera_cached_user'

function readCachedUser(): SpheraUser | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SpheraUser | null
    if (parsed && (parsed.id || parsed.username || parsed.email)) return parsed
  } catch {}
  return null
}

function writeCachedUser(u: SpheraUser | null) {
  try {
    if (u && (u.id || u.username || u.email)) {
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(u))
    } else {
      localStorage.removeItem(CACHED_USER_KEY)
    }
  } catch {}
}

// ─── Provider ───────────────────────────────────────────────────
export const SpheraAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient()
  const [user, setUserState] = useState<SpheraUser | null>(() => (getToken() ? readCachedUser() : null))
  const [isLoading, setIsLoading] = useState(true)
  // Track whether a concurrent setUser() call (from SSOCatcher or Login) has
  // already set the user so boot() doesn't overwrite with null on error.
  const userSetExternallyRef = useRef(false)

  const setUser = (u: SpheraUser | null) => {
    const valid = u && (u.id || u.username || u.email) ? u : null
    userSetExternallyRef.current = true
    writeCachedUser(valid)
    setUserState(valid)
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
            if (u) {
              writeCachedUser(u)
              setUserState(u)
            } else {
              // Refresh failed & user is genuinely unauthenticated
              clearTokens()
              writeCachedUser(null)
              invalidateCache()
              queryClient.clear()
              setUserState(null)
            }
          }
        } catch (err: any) {
          // Only clear tokens on genuine authentication errors (401 / 403).
          // Network errors, timeouts, server 5xx, etc. must NOT log the user out —
          // keep cached user profile so offline/flaky mode still shows real name & avatar.
          const status = Number(err?.status);
          const isAuthError = err?.isAuthError === true || status === 401 || status === 403;
          if (isAuthError) {
            clearTokens()
            writeCachedUser(null)
            invalidateCache()
            queryClient.clear()
            if (!userSetExternallyRef.current) setUserState(null)
          } else if (!userSetExternallyRef.current) {
            const cached = readCachedUser()
            if (cached) setUserState(cached)
          }
        }
      }

      setIsLoading(false)
    }

    boot()
  }, [queryClient])

  // Auto-refresh profile & stale queries whenever the student returns to the app/tab
  useEffect(() => {
    let lastResumeAt = Date.now()
    const handleResume = () => {
      if (document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - lastResumeAt < 30_000) return
      lastResumeAt = now

      if (getToken()) {
        void getCurrentUser()
          .then((u) => {
            if (u) {
              writeCachedUser(u)
              setUserState(u)
            }
          })
          .catch(() => {})
        void queryClient.invalidateQueries({ queryKey: ['sphera'] })
      }
    }
    document.addEventListener('visibilitychange', handleResume)
    window.addEventListener('online', handleResume)
    return () => {
      document.removeEventListener('visibilitychange', handleResume)
      window.removeEventListener('online', handleResume)
    }
  }, [queryClient])

  const logout = () => {
    podcastStore.close()
    clearTokens()
    writeCachedUser(null)
    clearGrowthCache()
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
