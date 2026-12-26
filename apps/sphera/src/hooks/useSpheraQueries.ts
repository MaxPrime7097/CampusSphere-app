import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getSessions,
  getAnnales,
  getMyQuizSessions,
  getQuota,
  getSession,
  getAnnale,
  getStandaloneChatThreads,
  getPlannerSubjects,
  getPlannerToday,
  getPlannerPlan,
  getSessionStudyProgress,
  getCompanionBriefing,
  type GenerationQuota,
  type StudySubjectItem,
  type PlannerTodayData,
  type RevisionPlanData,
  type StudyProgressData,
  type CompanionBriefingData,
} from '../services/spheraApi'
import { getCached, setCached, getOngoingGenerations } from '../utils/sessionCache'
import { getOfflineRecord } from '../utils/offlineStudyStore'
import { queryClient } from '../lib/queryClient'

async function withOfflineFallback<T>(cacheKey: string, fetcher: () => Promise<T>): Promise<T> {
  try {
    const fresh = await fetcher()
    setCached(cacheKey, fresh)
    return fresh
  } catch (err) {
    const offline = await getOfflineRecord<T>(cacheKey)
    if (offline !== null) {
      return offline
    }
    throw err
  }
}

const CACHE_QUOTA_KEY = 'sphera_cached_quota'

// ─── Query Keys ───────────────────────────────────────────────────────────

export const spheraKeys = {
  all: ['sphera'] as const,
  sessions: () => ['sphera', 'sessions'] as const,
  annales: () => ['sphera', 'annales'] as const,
  quizSessions: () => ['sphera', 'quiz_sessions'] as const,
  chatThreads: () => ['sphera', 'chat_threads'] as const,
  quota: () => ['sphera', 'quota'] as const,
  detail: (id: string | number, type: 'session' | 'annale' = 'session') => ['sphera', 'detail', String(id), type] as const,
  plannerSubjects: () => ['sphera', 'planner', 'subjects'] as const,
  plannerToday: () => ['sphera', 'planner', 'today'] as const,
  plannerPlan: () => ['sphera', 'planner', 'plan'] as const,
  companionBriefing: () => ['sphera', 'companion', 'briefing'] as const,
  studyProgress: (sessionId: string | number) => ['sphera', 'progress', String(sessionId)] as const,
}

// ─── Queries ──────────────────────────────────────────────────────────────

export function useSessionsQuery(enabled = true) {
  return useQuery({
    queryKey: spheraKeys.sessions(),
    queryFn: () =>
      withOfflineFallback('sessions_list', async () => {
        const res = await getSessions()
        const d = (res as any)?.data
        return Array.isArray(d) ? d : Array.isArray(res) ? (res as any) : []
      }),
    initialData: () => getCached<any[]>('sessions_list') || undefined,
    initialDataUpdatedAt: 0,
    enabled,
    networkMode: 'offlineFirst',
    staleTime: 60 * 1000,
  })
}

export function useAnnalesQuery(enabled = true) {
  return useQuery({
    queryKey: spheraKeys.annales(),
    queryFn: () =>
      withOfflineFallback('annales_list', async () => {
        const res = await getAnnales()
        const d = (res as any)?.data
        return Array.isArray(d) ? d : Array.isArray(res) ? (res as any) : []
      }),
    initialData: () => getCached<any[]>('annales_list') || undefined,
    initialDataUpdatedAt: 0,
    enabled,
    networkMode: 'offlineFirst',
    staleTime: 60 * 1000,
  })
}

export function useQuizSessionsQuery(enabled = true) {
  return useQuery({
    queryKey: spheraKeys.quizSessions(),
    queryFn: () =>
      withOfflineFallback('quiz_sessions_list', async () => {
        const res = await getMyQuizSessions()
        const d = (res as any)?.data
        return Array.isArray(d) ? d : Array.isArray(res) ? (res as any) : []
      }),
    initialData: () => getCached<any[]>('quiz_sessions_list') || undefined,
    initialDataUpdatedAt: 0,
    enabled,
    networkMode: 'offlineFirst',
    staleTime: 60 * 1000,
  })
}

export function useChatThreadsQuery(enabled = true) {
  return useQuery({
    queryKey: spheraKeys.chatThreads(),
    queryFn: async () => {
      const res = await getStandaloneChatThreads()
      const d = (res as any)?.data
      const list = Array.isArray(d) ? d : Array.isArray(res) ? (res as any) : []
      return list
    },
    enabled,
    staleTime: 2 * 60 * 1000,
  })
}

export function useQuotaQuery(enabled = true) {
  return useQuery({
    queryKey: spheraKeys.quota(),
    queryFn: async () => {
      const res = await getQuota()
      const data = res?.data || { used: 0, remaining: 10, limit: 10, resetsOn: '' }
      try {
        localStorage.setItem(CACHE_QUOTA_KEY, JSON.stringify(data))
      } catch {}
      return data as GenerationQuota
    },
    initialData: () => {
      try {
        const raw = localStorage.getItem(CACHE_QUOTA_KEY)
        if (raw) return JSON.parse(raw) as GenerationQuota
      } catch {}
      return undefined
    },
    initialDataUpdatedAt: 0,
    enabled,
    staleTime: 60 * 1000,
  })
}

export function useSessionDetailQuery(id: string | number | undefined, type: 'session' | 'annale' = 'session') {
  const ongoing = id ? getOngoingGenerations(id) : []
  const hasOngoing = ongoing.length > 0

  return useQuery({
    queryKey: spheraKeys.detail(id || '', type),
    queryFn: async () => {
      if (!id) throw new Error('ID manquant')
      const cacheKey = `session_detail_${id}`
      return withOfflineFallback(cacheKey, async () => {
        const primaryFn = type === 'annale' ? getAnnale : getSession
        try {
          const res = await primaryFn(id)
          return (res as any)?.data ?? res
        } catch {
          // Fallback to other endpoint if route doesn't match backend classification
          const fallbackFn = type === 'annale' ? getSession : getAnnale
          const res = await fallbackFn(id)
          return (res as any)?.data ?? res
        }
      })
    },
    initialData: () => {
      if (!id) return undefined
      return getCached(`session_detail_${id}`) || undefined
    },
    initialDataUpdatedAt: 0,
    enabled: Boolean(id),
    networkMode: 'offlineFirst',
    staleTime: 60 * 1000,
    // Poll every 3 seconds if an ongoing AI generation is in progress in the background!
    refetchInterval: hasOngoing ? 3000 : false,
  })
}

// ─── Cache Invalidation Helpers ──────────────────────────────────────────

export function invalidateSpheraSessions() {
  queryClient.invalidateQueries({ queryKey: spheraKeys.sessions() })
  queryClient.invalidateQueries({ queryKey: spheraKeys.annales() })
  queryClient.invalidateQueries({ queryKey: spheraKeys.quizSessions() })
  queryClient.invalidateQueries({ queryKey: spheraKeys.chatThreads() })
}

export function invalidateSpheraQuota() {
  queryClient.invalidateQueries({ queryKey: spheraKeys.quota() })
}

export function usePlannerSubjectsQuery(enabled = true) {
  return useQuery<StudySubjectItem[]>({
    queryKey: spheraKeys.plannerSubjects(),
    queryFn: () =>
      withOfflineFallback('planner_subjects', async () => {
        const res = await getPlannerSubjects()
        return Array.isArray(res?.data) ? res.data : []
      }),
    enabled,
    networkMode: 'offlineFirst',
    staleTime: 60 * 1000,
  })
}

export function usePlannerTodayQuery(enabled = true) {
  return useQuery<PlannerTodayData>({
    queryKey: spheraKeys.plannerToday(),
    queryFn: () =>
      withOfflineFallback('planner_today', async () => {
        const res = await getPlannerToday()
        return res.data
      }),
    enabled,
    networkMode: 'offlineFirst',
    staleTime: 30 * 1000,
  })
}

export function usePlannerPlanQuery(enabled = true) {
  return useQuery<RevisionPlanData | null>({
    queryKey: spheraKeys.plannerPlan(),
    queryFn: () =>
      withOfflineFallback('planner_plan', async () => {
        const res = await getPlannerPlan()
        return res?.data ?? null
      }),
    enabled,
    networkMode: 'offlineFirst',
    staleTime: 30 * 1000,
  })
}

export function useCompanionBriefingQuery(enabled = true) {
  return useQuery<CompanionBriefingData | null>({
    queryKey: spheraKeys.companionBriefing(),
    queryFn: async () => {
      try {
        const res = await getCompanionBriefing()
        return res?.data ?? null
      } catch {
        return null
      }
    },
    enabled,
    staleTime: 30 * 1000,
  })
}

export function invalidateSpheraBriefing() {
  queryClient.invalidateQueries({ queryKey: spheraKeys.companionBriefing() })
}

export function invalidateSpheraPlanner() {
  queryClient.invalidateQueries({ queryKey: spheraKeys.plannerSubjects() })
  queryClient.invalidateQueries({ queryKey: spheraKeys.plannerToday() })
  queryClient.invalidateQueries({ queryKey: spheraKeys.plannerPlan() })
  queryClient.invalidateQueries({ queryKey: spheraKeys.companionBriefing() })
}

export function useSessionStudyProgressQuery(sessionId?: string | number | null) {
  return useQuery<StudyProgressData | null>({
    queryKey: spheraKeys.studyProgress(sessionId || 'none'),
    queryFn: async () => {
      if (!sessionId) return null
      const res = await getSessionStudyProgress(sessionId)
      return res?.data ?? null
    },
    enabled: Boolean(sessionId),
    staleTime: 60 * 1000,
  })
}

export function invalidateSessionStudyProgress(sessionId?: string | number | null) {
  if (!sessionId) return
  queryClient.invalidateQueries({ queryKey: spheraKeys.studyProgress(sessionId) })
}

export function invalidateSessionDetail(id: string | number, type: 'session' | 'annale' = 'session') {
  queryClient.invalidateQueries({ queryKey: spheraKeys.detail(id, type) })
}

export function updateSessionDetailCache(
  id: string | number,
  type: 'session' | 'annale' = 'session',
  updater: (prevSession: any) => any
) {
  const queryKey = spheraKeys.detail(id, type)
  queryClient.setQueryData(queryKey, (old: any) => {
    const base = old || getCached(`session_detail_${id}`)
    if (!base) return old
    const updated = updater(base)
    setCached(`session_detail_${id}`, updated)
    return updated
  })

  const stored = getCached(`session_detail_${id}`)
  if (stored) {
    const updated = updater(stored)
    setCached(`session_detail_${id}`, updated)
  }
}

