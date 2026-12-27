/**
 * Sphera API Service
 * Toutes les requêtes vers api.campussphere.app
 * Supporte mode invité (sans token) et mode connecté (avec JWT)
 */
export * from "@cs/types";
import { getApiBase as resolveSharedApiBase, createSingleFlightRefresh } from "@cs/api-client";
import { nativeStorage } from "@cs/mobile";
import { encodeHashId } from "../lib/hashids";
import i18n from "../i18n";

function toHashId(id: number | string): string {
  const s = String(id).trim();
  if (/^\d+$/.test(s)) {
    return encodeHashId(Number(s)) || s;
  }
  return s;
}
import type {
  GenerationQuota,
  SpheraPreferencesData,
  SpheraProfileData,
  SpheraStatsData,
} from "@cs/types";

const tApiErr = (key: string, opts?: Record<string, string | number>): string =>
  i18n.t(`study:apiErrors.${key}`, opts ?? {}) as string;

const getApiBase = () => resolveSharedApiBase(import.meta.env.VITE_API_URL);
export const API_BASE = getApiBase();

export function resolveMediaUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url;
  return `${API_BASE.replace(/\/$/, '')}/${url.replace(/^\//, '')}`;
}

// ─── Auth helpers ───────────────────────────────────────────────
export function getToken(): string | null {
  try { return localStorage.getItem('sphera_access') } catch { return null }
}
export function getRefreshToken(): string | null {
  try { return localStorage.getItem('sphera_refresh') } catch { return null }
}
export function setTokens(access: string, refresh: string) {
  localStorage.setItem('sphera_access', access)
  localStorage.setItem('sphera_refresh', refresh)
  void nativeStorage.set('sphera_access', access)
  void nativeStorage.set('sphera_refresh', refresh)
}
export function clearTokens() {
  localStorage.removeItem('sphera_access')
  localStorage.removeItem('sphera_refresh')
  void nativeStorage.remove('sphera_access')
  void nativeStorage.remove('sphera_refresh')
}
export async function hydrateTokensFromNativeStorage(): Promise<boolean> {
  if (getToken()) return true
  const [access, refresh] = await Promise.all([
    nativeStorage.get('sphera_access'),
    nativeStorage.get('sphera_refresh'),
  ])
  if (access) {
    try {
      localStorage.setItem('sphera_access', access)
      if (refresh) localStorage.setItem('sphera_refresh', refresh)
    } catch {}
    return true
  }
  return false
}

export class SpheraApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly isAuthError: boolean;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "SpheraApiError";
    this.status = status;
    this.code = code;
    this.isAuthError = status === 401 || status === 403;
  }
}

const { refreshOnce: refreshAccessTokenOnce } = createSingleFlightRefresh({
  getApiBase: () => API_BASE,
  getRefreshToken,
  setTokens,
});

// ─── Core fetch ─────────────────────────────────────────────────
function translateSpheraApiError(errJson: any, status: number): string {
  if (!errJson && status === 429) {
    return tApiErr("rateLimit429");
  }

  const FIELD_NAMES: Record<string, string> = {
    email: tApiErr("fields.email"),
    password: tApiErr("fields.password"),
    confirm_password: tApiErr("fields.confirm_password"),
    username: tApiErr("fields.username"),
    first_name: tApiErr("fields.first_name"),
    last_name: tApiErr("fields.last_name"),
    file: tApiErr("fields.file"),
    roomCode: tApiErr("fields.roomCode"),
    title: tApiErr("fields.title"),
  }

  // 1. Extraire les erreurs de champs (Zod/backend field_errors ou DRF errors)
  const fieldIssues: string[] = []
  const fieldSources = [errJson?.field_errors, errJson?.errors].filter(Boolean)

  for (const src of fieldSources) {
    if (typeof src === 'object' && !Array.isArray(src)) {
      for (const [field, msgs] of Object.entries(src)) {
        const fieldLabel = FIELD_NAMES[field] || field
        const msgList = Array.isArray(msgs) ? msgs : [msgs]
        const cleanMsgs = msgList
          .map((m: any) => {
            const str = typeof m === 'string' ? m : m?.message || m?.msg || JSON.stringify(m)
            // Traduction des messages Zod courants
            if (str.includes('Invalid email')) return tApiErr("invalidEmail")
            if (str.includes('at least 8 character')) return tApiErr("minPassword8")
            if (str.includes('Required')) return tApiErr("required")
            return str
          })
          .join(', ')

        if (field === 'non_field_errors' || field === '_all_') {
          fieldIssues.push(cleanMsgs)
        } else {
          fieldIssues.push(`${fieldLabel} : ${cleanMsgs}`)
        }
      }
    } else if (Array.isArray(src)) {
      src.forEach((item: any) => {
        fieldIssues.push(typeof item === 'string' ? item : item?.message || item?.msg || JSON.stringify(item))
      })
    }
  }

  const raw = errJson?.message || errJson?.error || errJson?.detail || ""
  if (fieldIssues.length > 0) {
    return fieldIssues.join(' • ')
  }

  const lower = String(raw).toLowerCase();

  // 2. Erreurs d'authentification et comptes

  // SSO-only account: user registered via Google/Supabase, has no password
  if (errJson?.error === "sso_account" || lower.includes("sso_account") || lower.includes("uses campussphere sso")) {
    return tApiErr("ssoAccount");
  }

  if (
    lower.includes("invalid credentials") ||
    lower.includes("invalid_credentials") ||
    lower.includes("mot de passe incorrect") ||
    lower.includes("incorrect password")
  ) {
    return tApiErr("invalidCredentials");
  }

  if (lower.includes("account is disabled") || lower.includes("account_disabled")) {
    return tApiErr("accountDisabled");
  }

  if (lower.includes("account no longer exists") || lower.includes("user not found")) {
    return tApiErr("userNotFound");
  }

  if (lower.includes("already exists") || lower.includes("unique constraint") || lower.includes("conflict")) {
    if (lower.includes("email")) {
      return tApiErr("emailExists");
    }
    if (lower.includes("username")) {
      return tApiErr("usernameExists");
    }
    return tApiErr("alreadyExists");
  }

  if (lower.includes("passwords do not match") || lower.includes("passwords_dont_match")) {
    return tApiErr("passwordsMismatch");
  }

  // 3. Quota et Rate limiting
  if (
    status === 429 ||
    lower === "rate_limit" ||
    lower === "rate_limited" ||
    lower.includes("too many requests") ||
    lower.includes("throttled")
  ) {
    if (lower.includes("weekly_limit_reached") || lower.includes("tu as utilisé tes")) {
      return tApiErr("weeklyLimitReached");
    }
    if (lower.includes("insufficient_quota") || lower.includes("quota insuffisant")) {
      return tApiErr("insufficientQuota");
    }
    const match = String(raw).match(/available in (\d+)\s*seconds/i);
    if (match?.[1]) {
      return tApiErr("retryInSeconds", { seconds: match[1] });
    }
    return tApiErr("tooManyRequests");
  }

  if (lower.includes("weekly_limit_reached")) {
    return tApiErr("weeklyLimitShort");
  }
  if (lower.includes("insufficient_quota")) {
    return tApiErr("insufficientQuotaShort");
  }

  // 4. Fichiers et Uploads
  if (status === 413 || lower.includes("too large") || lower.includes("file_too_large")) {
    return tApiErr("fileTooLarge");
  }
  if (status === 415 || lower.includes("unsupported") || lower.includes("invalid file type")) {
    return tApiErr("unsupportedFileType");
  }

  // 5. Providers IA
  if (status === 503 || lower.includes("ai_providers_failed") || lower.includes("allprovidersfailed") || lower.includes("all ai providers failed")) {
    return tApiErr("aiProvidersFailed");
  }

  // 6. Statuts HTTP génériques
  if (status === 401) {
    return tApiErr("unauthorized");
  }
  if (status === 403) {
    if (lower.includes("account_required")) {
      return tApiErr("accountRequired");
    }
    return raw || tApiErr("forbidden");
  }
  if (status === 404) {
    return raw || tApiErr("notFound");
  }
  if (status === 400) {
    return raw || tApiErr("badRequest");
  }
  if (status >= 500) {
    return tApiErr("serverError");
  }

  return raw || tApiErr("httpFallback", { status });
}

async function apiFetch<T>(
  path: string,
  options: { method?: string; body?: unknown | FormData; requireAuth?: boolean; _retry?: boolean; signal?: AbortSignal } = {}
): Promise<T> {
  const { method = 'GET', body, requireAuth = false, _retry = false, signal } = options
  const url = `${API_BASE.replace(/\/$/, '')}/${path.replace(/^\//, '')}`
  const token = getToken()

  if (requireAuth && !token) {
    throw new Error(tApiErr("authRequired"))
  }

  const headers: Record<string, string> = {}
  if (token) headers['Authorization'] = `Bearer ${token}`
  if (!(body instanceof FormData)) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal,
    })
  } catch (netErr: any) {
    if (netErr?.name === 'AbortError' || signal?.aborted) {
      throw netErr
    }
    throw new Error(tApiErr("networkError"))
  }

  if (!res.ok) {
    // Si expiration du token (401) et que nous n'avons pas déjà réessayé, tente de rafraîchir
    // (jamais sur /login, /register ou /refresh, ni sans session locale existante).
    const isAuthEndpoint =
      path.includes('auth/login') ||
      path.includes('auth/register') ||
      path.includes('auth/refresh');
    if (res.status === 401 && !_retry && !isAuthEndpoint && (requireAuth || Boolean(token || getRefreshToken()))) {
      const newAccess = await refreshAccessTokenOnce();
      if (newAccess && newAccess !== "TEMPORARY_ERROR") {
        // Re-tente la requête avec le nouveau token (setTokens déjà appelé dans performRefreshRaw)
        return apiFetch<T>(path, { ...options, _retry: true });
      }
      if (newAccess === "TEMPORARY_ERROR") {
        throw new SpheraApiError(
          tApiErr("temporaryConnectionError"),
          503,
          "temporary_error",
        );
      }
      clearTokens();
    }

    const ct = res.headers.get('content-type') || ''
    if (ct.includes('application/json')) {
      const err = await res.json().catch(() => ({}))
      throw new SpheraApiError(
        translateSpheraApiError(err, res.status),
        res.status,
        typeof err?.error === 'string' ? err.error : undefined,
      )
    }
    const text = await res.text().catch(() => '')
    throw new SpheraApiError(translateSpheraApiError({ message: text }, res.status), res.status)
  }

  const ct = res.headers.get('content-type') || ''
  if (ct.includes('application/json')) return res.json() as Promise<T>
  return res.text() as unknown as Promise<T>
}

export interface WebSource {
  title: string
  url: string
  domain: string
  snippet?: string
  favicon?: string
}

export type AgenticStudyTool = 'fiche' | 'quiz' | 'flashcards' | 'mindmap'

export type ChatActionSpec =
  | { type: 'remember_note'; note: string }
  | { type: 'add_subject_exam'; name: string; examDate?: string | null; weight?: number }
  | { type: 'rebalance_plan'; dailyLoad?: number; summary?: string }
  | { type: 'save_note'; title: string; content?: string }
  | {
      type: 'generate_artefact'
      toolType: 'flashcards' | 'quiz'
      topic: string
      useAttachedCourse?: boolean
      subjectId?: number
      subjectName?: string
    }
  | {
      type: 'create_course_session'
      title: string
      tools: AgenticStudyTool[]
      useAttachedCourse?: boolean
      subjectId?: number
      subjectName?: string
    }
  | {
      type: 'cross_annale_with_subject'
      annaleId?: number
      annaleTitle?: string
      subjectId?: number
      subjectName?: string
      mode?: 'complete' | 'rapide'
    }

export type ChatActionUndoPayload =
  | { type: 'remember_note'; note: string }
  | {
      type: 'add_subject_exam'
      subjectId: number
      created: boolean
      previousExamDate: string | null
      previousWeight: number
    }

export interface ChatActionEnvelope {
  id: string
  action: ChatActionSpec
  status: 'pending' | 'executed' | 'undone' | 'error'
  summary?: string
  linkUrl?: string
  linkLabel?: string
  undoPayload?: ChatActionUndoPayload
}

export async function streamApiFetch({
  path,
  body,
  onToken,
  onStatus,
  onSources,
  onActions,
  signal,
  _retry = false,
}: {
  path: string
  body: Record<string, unknown>
  onToken: (token: string) => void
  onStatus?: (status: string, query?: string) => void
  onSources?: (sources: WebSource[]) => void
  onActions?: (actions: ChatActionEnvelope[]) => void
  signal?: AbortSignal
  _retry?: boolean
}): Promise<{ fullText: string; metadata?: any; sources?: WebSource[]; actions?: ChatActionEnvelope[] }> {
  const url = `${API_BASE.replace(/\/$/, '')}/${path.replace(/^\//, '')}`
  const token = getToken()

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'text/event-stream',
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...body, stream: true }),
      credentials: 'include',
      signal,
    })
  } catch (netErr: any) {
    if (netErr?.name === 'AbortError' || signal?.aborted) {
      const abortErr = new Error(tApiErr("streamAborted"))
      abortErr.name = 'AbortError'
      throw abortErr
    }
    throw new Error(tApiErr("streamNetworkError"))
  }

  if (!res.ok) {
    if (res.status === 401 && !_retry) {
      const newAccess = await refreshAccessTokenOnce()
      if (newAccess && newAccess !== 'TEMPORARY_ERROR') {
        return streamApiFetch({
          path,
          body,
          onToken,
          onStatus,
          onSources,
          onActions,
          signal,
          _retry: true,
        })
      }
      if (newAccess === 'TEMPORARY_ERROR') {
        throw new SpheraApiError(
          tApiErr("temporaryConnectionError"),
          503,
          'temporary_error',
        )
      }
      clearTokens()
    }

    const ct = res.headers.get('content-type') || ''
    if (ct.includes('application/json')) {
      const err = await res.json().catch(() => ({}))
      throw new SpheraApiError(
        translateSpheraApiError(err, res.status),
        res.status,
        typeof err?.error === 'string' ? err.error : undefined,
      )
    }
    const text = await res.text().catch(() => '')
    throw new SpheraApiError(translateSpheraApiError({ message: text }, res.status), res.status)
  }

  if (!res.body) {
    throw new Error(tApiErr("streamUnavailable"))
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let fullText = ''
  let metadata: any = null
  let collectedSources: WebSource[] | undefined
  let collectedActions: ChatActionEnvelope[] | undefined

  try {
    while (true) {
      if (signal?.aborted) break
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data:')) continue
        const dataStr = trimmed.slice(5).trim()
        if (dataStr === '[DONE]') break
        try {
          const parsed = JSON.parse(dataStr)
          if (parsed.error) {
            throw new Error(parsed.error)
          }
          if (typeof parsed.status === 'string') {
            onStatus?.(parsed.status, typeof parsed.query === 'string' ? parsed.query : undefined)
          }
          if (Array.isArray(parsed.sources)) {
            collectedSources = parsed.sources as WebSource[]
            onSources?.(collectedSources)
          }
          if (Array.isArray(parsed.actions)) {
            collectedActions = parsed.actions as ChatActionEnvelope[]
            onActions?.(collectedActions)
          }
          if (parsed.token) {
            fullText += parsed.token
            onToken(parsed.token)
          }
          if (parsed.done) {
            metadata = parsed.message || parsed.entry || parsed
          }
        } catch (jsonErr: any) {
          if (jsonErr.message && !jsonErr.message.includes('JSON')) {
            throw jsonErr
          }
        }
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      return { fullText, metadata, sources: collectedSources, actions: collectedActions }
    }
    throw err
  } finally {
    reader.releaseLock()
  }

  return { fullText, metadata, sources: collectedSources, actions: collectedActions }
}

// ─── Auth API ────────────────────────────────────────────────────

export async function loginWithCS(email: string, password: string) {
  const res = await apiFetch<{
    success: boolean
    data: { user: any; tokens: { accessToken: string; refreshToken: string } }
  }>('api/users/auth/login/', { method: 'POST', body: { email, password } })

  const tokens = res?.data?.tokens
  if (tokens?.accessToken) {
    setTokens(tokens.accessToken, tokens.refreshToken)
  }
  return res?.data?.user
}

export async function registerOnSphera(params: {
  first_name: string
  last_name: string
  email: string
  password: string
  confirm_password: string
  username: string
}) {
  const res = await apiFetch<{
    success: boolean
    data: { user: any; tokens: { accessToken: string; refreshToken: string } }
  }>('api/users/auth/register/', { method: 'POST', body: params })

  const tokens = res?.data?.tokens
  if (tokens?.accessToken) {
    setTokens(tokens.accessToken, tokens.refreshToken)
  }
  return res?.data?.user
}

interface AuthUserRecord {
  id: number;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  avatar?: string | null;
  is_profile_complete?: boolean;
  [key: string]: unknown;
}

function extractValidUser(payload: unknown): AuthUserRecord | null {
  const candidate =
    payload && typeof payload === 'object' && 'data' in payload
      ? (payload as { data?: unknown }).data
      : payload
  if (!candidate || typeof candidate !== 'object') return null
  const record = candidate as Partial<AuthUserRecord>
  if (!record.id && !record.username && !record.email) return null
  return record as AuthUserRecord
}

export async function getCurrentUser(): Promise<AuthUserRecord | null> {
  const res = await apiFetch<{ success?: boolean; authenticated?: boolean; data?: unknown }>(
    'api/users/auth/me/',
    { requireAuth: true },
  )
  const user = extractValidUser(res)
  if (user) return user

  // `/api/users/auth/me/` is dual-mode and returns HTTP 200 `{ authenticated: false, data: null }`
  // when the 1h access token expires (instead of 401), bypassing apiFetch's 401 auto-refresh.
  // Explicitly refresh once and retry so the real user profile always loads cleanly.
  if (getRefreshToken()) {
    const refreshed = await refreshAccessTokenOnce()
    if (refreshed && refreshed !== 'TEMPORARY_ERROR') {
      const retryRes = await apiFetch<{ success?: boolean; authenticated?: boolean; data?: unknown }>(
        'api/users/auth/me/',
        { requireAuth: true },
      )
      return extractValidUser(retryRes)
    }
    if (refreshed === 'TEMPORARY_ERROR') {
      throw new SpheraApiError('Temporary refresh error', 503)
    }
  }

  return null
}

export async function createSsoCode(): Promise<string | null> {
  try {
    const res = await apiFetch<{
      success: boolean;
      data?: { code?: string };
      code?: string;
    }>('api/auth/sso/code/', {
      method: 'POST',
      body: {},
    });
    return res?.data?.code ?? res?.code ?? null;
  } catch {
    return null;
  }
}

export async function exchangeSsoCode(code: string) {
  const res = await apiFetch<{
    success: boolean;
    data: { access: string; refresh: string };
  }>('api/auth/sso/exchange/', {
    method: 'POST',
    body: { code },
  });
  const payload = res?.data ?? (res as any);
  if (payload?.access) {
    setTokens(payload.access, payload.refresh || '');
  }
  return payload;
}

export async function requestWsTicket(): Promise<string> {
  const res = await apiFetch<{
    success: boolean;
    data: { ticket: string; expires_in: number };
  }>('api/auth/ws-ticket/', {
    method: 'POST',
    requireAuth: true,
  });
  const ticket = res?.data?.ticket ?? (res as any)?.ticket;
  if (!ticket || typeof ticket !== 'string') {
    throw new Error(tApiErr("wsTicketError"));
  }
  return ticket;
}

export async function logoutFromSphera() {
  const refresh = getRefreshToken()
  try {
    await apiFetch('api/users/auth/logout/', {
      method: 'POST',
      body: refresh ? { refresh } : {},
      requireAuth: true,
    })
  } finally {
    clearTokens()
  }
}

// ─── Guest Generate (sans auth, rate limité) ─────────────────────

export type GuestToolType = 'fiche' | 'quiz' | 'flashcards' | 'annale'

export async function guestGenerate(params: {
  file: File
  tool_type: GuestToolType
  mode?: 'complete' | 'rapide'
}) {
  const formData = new FormData()
  formData.append('file', params.file)
  formData.append('tool_type', params.tool_type)
  if (params.mode) formData.append('mode', params.mode)

  return apiFetch<{
    success: boolean
    tool_type: GuestToolType
    mode?: string
    content: any
  }>('api/sphera/guest/generate/', { method: 'POST', body: formData })
}

// ─── Authenticated Generate ──────────────────────────────────────

export type ToolType = 'fiche' | 'quiz' | 'flashcards' | 'mindmap' | 'audio'

export function notifyQuotaUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sphera:quota-updated'))
  }
}

export async function generateFromUpload(params: { file: File; tool_types?: ToolType[]; signal?: AbortSignal }) {
  const formData = new FormData()
  formData.append('file', params.file)
  formData.append('tool_types', JSON.stringify(params.tool_types || []))
  const res = await apiFetch<{ success: boolean; data: any; cached: boolean }>('api/sphera/generate/from-upload/', {
    method: 'POST',
    body: formData,
    requireAuth: true,
    signal: params.signal,
  })
  notifyQuotaUpdated()
  return res
}

export async function generateMindmap(file: File, signal?: AbortSignal) {
  const formData = new FormData()
  formData.append('file', file)
  const res = await apiFetch<{ success: boolean; data: any }>('api/sphera/generate/mindmap/', {
    method: 'POST',
    body: formData,
    requireAuth: true,
    signal,
  })
  notifyQuotaUpdated()
  return res
}

export async function generateAudioSummary(file: File, signal?: AbortSignal) {
  const formData = new FormData()
  formData.append('file', file)
  const res = await apiFetch<{ success: boolean; data: any }>('api/sphera/generate/audio/', {
    method: 'POST',
    body: formData,
    requireAuth: true,
    signal,
  })
  notifyQuotaUpdated()
  return res
}

export async function addToolToSession(sessionId: number | string, toolType: ToolType) {
  const res = await apiFetch<{ success: boolean; data: any }>(`api/sphera/sessions/${sessionId}/add-tool/`, {
    method: 'PATCH',
    body: { tool_type: toolType },
    requireAuth: true,
  })
  notifyQuotaUpdated()
  return res
}

export async function createFromSelection(
  sessionId: number | string,
  toolType: 'quiz' | 'flashcards',
  selectedText: string,
) {
  return apiFetch<{
    success: boolean
    data: {
      created_item: any
      created_items?: any[]
      count?: number
      tool_type: 'quiz' | 'flashcards'
      session: any
    }
  }>(`api/sphera/sessions/${sessionId}/create-from-selection/`, {
    method: 'POST',
    body: { tool_type: toolType, selected_text: selectedText },
    requireAuth: true,
  })
}

export async function getSuggestions(sessionId: number | string): Promise<string[]> {
  try {
    const res = await apiFetch<{ success: boolean; data: { suggestions: string[] } }>(
      `api/sphera/sessions/${sessionId}/suggestions/`,
      { requireAuth: true }
    )
    return res?.data?.suggestions ?? []
  } catch {
    return []
  }
}

export async function generateAnnale(params: { file?: File; resource_id?: number; mode?: 'complete' | 'rapide'; subject_id?: number | null; init_only?: boolean; signal?: AbortSignal }) {
  const formData = new FormData()
  if (params.file) formData.append('file', params.file)
  if (params.resource_id) formData.append('resource_id', String(params.resource_id))
  if (params.mode) formData.append('mode', params.mode)
  if (params.subject_id) formData.append('subject_id', String(params.subject_id))
  if (params.init_only) formData.append('init_only', 'true')
  const res = await apiFetch<{ success: boolean; data: any }>(
    'api/sphera/generate/annale/',
    { method: 'POST', body: formData, requireAuth: true, signal: params.signal }
  )
  notifyQuotaUpdated()
  return res
}

export async function correctAnnale(id: number | string, mode: 'complete' | 'rapide' = 'complete', signal?: AbortSignal) {
  const res = await apiFetch<{ success: boolean; data: any }>(
    `api/sphera/annales/${id}/correct/`,
    { method: 'POST', body: { mode }, requireAuth: true, signal }
  )
  notifyQuotaUpdated()
  return res
}

// ─── Sessions (auth requis) ──────────────────────────────────────

export async function getSessions() {
  return apiFetch<{ success: boolean; data: any[] }>('api/sphera/sessions/', { requireAuth: true })
}

export async function getSession(id: number | string) {
  return apiFetch<{ success: boolean; data: any }>(`api/sphera/sessions/${id}/`, { requireAuth: true })
}

export async function deleteSession(id: number | string) {
  return apiFetch(`api/sphera/sessions/${id}/`, { method: 'DELETE', requireAuth: true })
}

export async function shareSession(id: number | string) {
  return apiFetch<{ success: boolean; data: any }>(`api/sphera/sessions/${id}/share/`, { method: 'POST', body: {}, requireAuth: true })
}

export async function updateSessionText(id: number | string, text: string) {
  return apiFetch<{ success: boolean; data: { extracted_text: string } }>(`api/sphera/sessions/${id}/text/`, {
    method: 'PATCH',
    body: { text },
    requireAuth: true,
  });
}

export async function askQuestion(id: number | string, question: string, type: 'session' | 'annale' = 'session', signal?: AbortSignal) {
  const endpoint = type === 'annale' ? `api/sphera/annales/${id}/ask/` : `api/sphera/sessions/${id}/ask/`;
  return apiFetch<{ success: boolean; data: any }>(
    endpoint,
    { method: 'POST', body: { question }, requireAuth: true, signal }
  )
}

export async function streamAskQuestion(
  id: number | string,
  question: string,
  type: 'session' | 'annale' = 'session',
  onToken: (token: string) => void,
  signal?: AbortSignal,
  options?: { ephemeral?: boolean },
) {
  const endpoint = type === 'annale' ? `api/sphera/annales/${id}/ask/` : `api/sphera/sessions/${id}/ask/`;
  return streamApiFetch({
    path: endpoint,
    body: { question, ...(options?.ephemeral ? { ephemeral: true } : {}) },
    onToken,
    signal,
  });
}

// ─── Sphera Artefacts & Multi-threads Q&A ────────────────────────

export interface ArtefactItem {
  id: number;
  sessionId: number;
  ownerId: number;
  type: 'quiz' | 'flashcards' | 'mindmap' | 'audio' | 'note' | 'annale_rapide' | 'annale_complete';
  title: string;
  subtitle?: string | null;
  content: any;
  targetChapter?: string | null;
  fromSelection: boolean;
  selectionText?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatThreadItem {
  id: number;
  sessionId: number;
  ownerId: number;
  title: string;
  messages: { id: number; role: 'user' | 'assistant'; content: string; createdAt: string }[];
  createdAt: string;
  updatedAt: string;
}

export async function getArtefacts(sessionId: number | string) {
  return apiFetch<{ success: boolean; data: ArtefactItem[] }>(`api/sphera/sessions/${sessionId}/artefacts/`, { requireAuth: true });
}

export async function createArtefact(
  sessionId: number | string,
  params: {
    type: 'quiz' | 'flashcards' | 'mindmap' | 'audio' | 'note' | 'annale_rapide' | 'annale_complete';
    title?: string;
    subtitle?: string;
    target_chapter?: string;
    selection_text?: string;
    content?: any;
  }
) {
  const res = await apiFetch<{ success: boolean; data: ArtefactItem }>(`api/sphera/sessions/${sessionId}/artefacts/`, {
    method: 'POST',
    body: params,
    requireAuth: true,
  });
  notifyQuotaUpdated();
  return res;
}

export async function updateArtefact(
  artefactId: number | string,
  params: { title?: string; subtitle?: string; content?: any }
) {
  return apiFetch<{ success: boolean; data: ArtefactItem }>(`api/sphera/artefacts/${artefactId}/`, {
    method: 'PATCH',
    body: params,
    requireAuth: true,
  });
}

export async function deleteArtefact(artefactId: number | string) {
  return apiFetch(`api/sphera/artefacts/${artefactId}/`, { method: 'DELETE', requireAuth: true });
}

export async function regenerateFiche(sessionId: number | string) {
  const res = await apiFetch<{ success: boolean; data: { fiche: any; session: any } }>(`api/sphera/sessions/${sessionId}/fiche/regenerate/`, {
    method: 'POST',
    requireAuth: true,
  });
  notifyQuotaUpdated();
  return res;
}

export async function getChatThreads(sessionId: number | string) {
  return apiFetch<{ success: boolean; data: ChatThreadItem[] }>(`api/sphera/sessions/${sessionId}/threads/`, { requireAuth: true });
}

export async function createChatThread(sessionId: number | string, title?: string) {
  return apiFetch<{ success: boolean; data: ChatThreadItem }>(`api/sphera/sessions/${sessionId}/threads/`, {
    method: 'POST',
    body: { title },
    requireAuth: true,
  });
}

export async function sendThreadMessage(threadId: number | string, question: string, signal?: AbortSignal) {
  return apiFetch<{ success: boolean; data: { id: number; role: 'assistant'; content: string; createdAt: string } }>(`api/sphera/threads/${threadId}/messages/`, {
    method: 'POST',
    body: { question },
    requireAuth: true,
    signal,
  });
}

export type ChatMode = 'tutor' | 'socratic' | 'exam' | 'express';

export interface ChatAttachment {
  type: 'image' | 'pdf';
  name: string;
  mimeType: string;
  size: number;
  url: string;
  storageKey: string;
  hasText?: boolean;
}

export async function getChatCapabilities() {
  return apiFetch<{ success: boolean; data: { webSearch: boolean; vision: boolean; voice?: boolean } }>(
    'api/sphera/chat/capabilities/',
    { requireAuth: true },
  );
}

export async function transcribeChatAudio(audioBlob: Blob, filename = 'dictation.webm') {
  const formData = new FormData();
  formData.append('audio', audioBlob, filename);
  return apiFetch<{ success: boolean; data: { text: string; provider: string; model: string } }>(
    'api/sphera/chat/transcribe/',
    {
      method: 'POST',
      body: formData,
      requireAuth: true,
    },
  );
}

export interface LearningMemorySnapshot {
  enabled: boolean;
  learningNotes: string[];
  upcomingExams: Array<{
    id: number;
    name: string;
    color: string;
    examDate: string;
    daysUntil: number;
    weight: number;
  }>;
  weakCourses: Array<{
    sessionId: number;
    title: string;
    score: number;
    subjectName: string | null;
  }>;
  strongCourses: Array<{
    sessionId: number;
    title: string;
    score: number;
  }>;
  todayTasks: Array<{
    id: number;
    label: string;
    actionType: string;
    subjectName: string | null;
    isOverdue: boolean;
  }>;
}

export async function getChatLearningMemory() {
  return apiFetch<{ success: boolean; data: LearningMemorySnapshot }>('api/sphera/chat/memory/', {
    method: 'GET',
    requireAuth: true,
  });
}

export async function updateChatLearningMemory(patch: {
  enabled?: boolean;
  learningNotes?: string[];
}) {
  return apiFetch<{ success: boolean; data: LearningMemorySnapshot }>('api/sphera/chat/memory/', {
    method: 'PATCH',
    body: patch,
    requireAuth: true,
  });
}

export async function uploadChatAttachment(file: File) {
  const formData = new FormData();
  formData.append('file', file);
  return apiFetch<{ success: boolean; data: ChatAttachment }>('api/sphera/chat/attachments/', {
    method: 'POST',
    body: formData,
    requireAuth: true,
  });
}

export async function executeChatAction(payload: {
  action: ChatActionSpec
  threadId?: number | null
  targetSessionId?: number | null
  targetSubjectId?: number | null
  questionText?: string
  answerText?: string
  attachmentStorageKeys?: string[]
}) {
  return apiFetch<{
    success: boolean
    data: {
      summary?: string
      linkUrl?: string
      linkLabel?: string
      sessionId?: number
      artefactId?: number
      annaleId?: number
      subjectId?: number | null
      subjectName?: string | null
      subjectUrl?: string
    }
  }>('api/sphera/chat/actions/execute/', {
    method: 'POST',
    body: payload,
    requireAuth: true,
  })
}

export async function undoChatAction(undoPayload: ChatActionUndoPayload) {
  return apiFetch<{ success: boolean; data: { message: string } }>('api/sphera/chat/actions/undo/', {
    method: 'POST',
    body: undoPayload,
    requireAuth: true,
  })
}

export async function streamThreadMessage(
  threadId: number | string,
  question: string,
  onToken: (token: string) => void,
  signal?: AbortSignal,
  options?: {
    replaceFromTurnIndex?: number;
    mode?: ChatMode;
    contextSessionId?: number | null;
    contextSubjectId?: number | null;
    webSearch?: boolean;
    attachments?: ChatAttachment[];
    onStatus?: (status: string, query?: string) => void;
    onSources?: (sources: WebSource[]) => void;
    onActions?: (actions: ChatActionEnvelope[]) => void;
  },
) {
  return streamApiFetch({
    path: `api/sphera/threads/${threadId}/messages/`,
    body: {
      question,
      ...(options?.replaceFromTurnIndex !== undefined
        ? { replaceFromTurnIndex: options.replaceFromTurnIndex }
        : {}),
      ...(options?.mode ? { mode: options.mode } : {}),
      ...(options?.contextSessionId ? { contextSessionId: options.contextSessionId } : {}),
      ...(options?.contextSubjectId ? { contextSubjectId: options.contextSubjectId } : {}),
      ...(options?.webSearch ? { webSearch: true } : {}),
      ...(options?.attachments && options.attachments.length > 0
        ? { attachments: options.attachments }
        : {}),
    },
    onToken,
    onStatus: options?.onStatus,
    onSources: options?.onSources,
    onActions: options?.onActions,
    signal,
  });
}

export async function deleteChatThread(threadId: number | string) {
  return apiFetch(`api/sphera/threads/${threadId}/`, { method: 'DELETE', requireAuth: true });
}

export async function renameChatThread(threadId: number | string, title: string) {
  return apiFetch<{ success: boolean; data: ChatThreadItem }>(`api/sphera/threads/${threadId}/`, {
    method: 'PATCH',
    body: { title },
    requireAuth: true,
  });
}

export async function getStandaloneChatThreads() {
  return apiFetch<{ success: boolean; data: ChatThreadItem[] }>('api/sphera/chat/threads/', { requireAuth: true });
}

export async function getStandaloneChatThread(threadId: number | string) {
  return apiFetch<{ success: boolean; data: ChatThreadItem }>(`api/sphera/chat/threads/${threadId}/`, { requireAuth: true });
}

export async function createStandaloneChatThread(params?: { question?: string; title?: string }, signal?: AbortSignal) {
  return apiFetch<{ success: boolean; data: ChatThreadItem }>('api/sphera/chat/threads/', {
    method: 'POST',
    body: params || {},
    requireAuth: true,
    signal,
  });
}

// ─── Annales (auth requis) ───────────────────────────────────────

export async function getAnnales() {
  return apiFetch<{ success: boolean; data: any[] }>('api/sphera/annales/', { requireAuth: true })
}

export async function getAnnale(id: number | string) {
  return apiFetch<{ success: boolean; data: any }>(`api/sphera/annales/${id}/`, { requireAuth: true })
}

export async function deleteAnnale(id: number | string) {
  return apiFetch(`api/sphera/annales/${id}/`, { method: 'DELETE', requireAuth: true })
}

export async function shareAnnale(id: number | string) {
  return apiFetch<{ success: boolean; data: any }>(`api/sphera/annales/${id}/share/`, { method: 'POST', body: {}, requireAuth: true })
}

// ── Quiz Live (Sphera Live V2.0 — Arena Pack Rentrée) ───────

export type QuizLiveMode = 'CLASSIC' | 'SPRINT_60S' | 'SURVIVAL';
export type QuizLiveDeliveryMode = 'LIVE' | 'ASYNC_CHALLENGE';

export interface QuizLiveQuestionInput {
  question: string;
  options: string[];
  correctIndex: number;
  timeLimit?: number;
  points?: number;
  explanation?: string | null;
  topicTag?: string | null;
}

export interface QuizLiveConfig {
  sprintDurationSec?: number;
  initialLives?: number;
}

export interface QuizLiveSourceSubject {
  id: number;
  name: string;
  color: string;
  coursesCount: number;
}

export interface QuizLiveSourceSession {
  id: number;
  title: string;
  subjectId: number | null;
  subjectName: string | null;
  subjectColor: string | null;
  hasExistingQuiz: boolean;
  existingQuizCount: number;
  existingQuizArtefactId: number | null;
  createdAt: string;
}

export interface QuizChallengeQuestion {
  questionIndex: number;
  question: string;
  options: string[];
  timeLimit: number;
  points: number;
  topicTag: string | null;
}

export interface QuizChallengeReviewItem {
  questionIndex: number;
  question: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  correct: boolean;
  pointsEarned: number;
  explanation: string | null;
  topicTag: string | null;
}

export interface QuizChallengeData {
  roomCode: string;
  title: string;
  mode: QuizLiveMode;
  deliveryMode: QuizLiveDeliveryMode;
  status: string;
  expiresAt: string | null;
  expired: boolean;
  config: QuizLiveConfig;
  questionCount: number;
  questions: QuizChallengeQuestion[];
  leaderboard: Array<{
    id: number;
    displayName: string;
    score: number;
    streak?: number;
    lives?: number | null;
    userId?: number;
    completedAt?: string | null;
  }>;
  participantCount: number;
}

export interface QuizChallengeSubmitResponse {
  participantId: number;
  displayName: string;
  score: number;
  bestScore: number;
  maxStreak: number;
  correctCount: number;
  totalAnswered: number;
  lives: number | null;
  eliminated: boolean;
  rank: number;
  totalParticipants: number;
  leaderboard: Array<{
    id: number;
    displayName: string;
    score: number;
    streak?: number;
    lives?: number | null;
    userId?: number;
    isCurrentPlayer?: boolean;
  }>;
  review: QuizChallengeReviewItem[];
}

export async function getQuizLiveSources() {
  return apiFetch<{
    success: boolean;
    data: {
      subjects: QuizLiveSourceSubject[];
      sessions: QuizLiveSourceSession[];
    };
  }>('api/quiz-live/sources/', { requireAuth: true });
}

export async function generateQuizFromPrompt(payload: {
  prompt: string;
  title?: string;
  difficulty?: 'lycee' | 'licence' | 'master';
  questionCount?: number;
  timeLimit?: number;
  points?: number;
}) {
  return apiFetch<{
    success: boolean;
    data: { title: string; questions: QuizLiveQuestionInput[]; creditsUsed: number };
  }>('api/quiz-live/generate-from-prompt/', {
    method: 'POST',
    body: payload,
    requireAuth: true,
  });
}

export async function createOrPreviewQuizFromStudySession(payload: {
  sessionId: number;
  artefactId?: number;
  title?: string;
  timeLimit?: number;
  points?: number;
  regenerate?: boolean;
  autoCreate?: boolean;
  mode?: QuizLiveMode;
  deliveryMode?: QuizLiveDeliveryMode;
  expiresInHours?: number;
  config?: QuizLiveConfig;
}) {
  return apiFetch<{
    success: boolean;
    data: {
      roomCode?: string;
      title: string;
      questions: QuizLiveQuestionInput[];
      sourceSessionId?: number;
      sourceSubjectId?: number | null;
      mode?: QuizLiveMode;
      deliveryMode?: QuizLiveDeliveryMode;
      expiresAt?: string | null;
      config?: QuizLiveConfig;
      creditsUsed: number;
    };
  }>('api/quiz-live/from-study-session/', {
    method: 'POST',
    body: payload,
    requireAuth: true,
  });
}

export async function createOrPreviewQuizFromSubject(payload: {
  subjectId: number;
  title?: string;
  timeLimit?: number;
  points?: number;
  autoCreate?: boolean;
  mode?: QuizLiveMode;
  deliveryMode?: QuizLiveDeliveryMode;
  expiresInHours?: number;
  config?: QuizLiveConfig;
}) {
  return apiFetch<{
    success: boolean;
    data: {
      roomCode?: string;
      title: string;
      questions: QuizLiveQuestionInput[];
      sourceSubjectId?: number;
      mode?: QuizLiveMode;
      deliveryMode?: QuizLiveDeliveryMode;
      expiresAt?: string | null;
      config?: QuizLiveConfig;
      creditsUsed: number;
    };
  }>('api/quiz-live/from-subject/', {
    method: 'POST',
    body: payload,
    requireAuth: true,
  });
}

export async function createQuizManual(
  title: string,
  questions: QuizLiveQuestionInput[],
  options?: {
    mode?: QuizLiveMode;
    deliveryMode?: QuizLiveDeliveryMode;
    expiresInHours?: number;
    sourceSessionId?: number | null;
    sourceSubjectId?: number | null;
    config?: QuizLiveConfig;
  },
) {
  return apiFetch<{ success: boolean; data: any }>('api/quiz-live/create-manual/', {
    method: 'POST',
    body: {
      title,
      questions,
      ...(options?.mode ? { mode: options.mode } : {}),
      ...(options?.deliveryMode ? { deliveryMode: options.deliveryMode } : {}),
      ...(options?.expiresInHours ? { expiresInHours: options.expiresInHours } : {}),
      ...(options?.sourceSessionId ? { sourceSessionId: options.sourceSessionId } : {}),
      ...(options?.sourceSubjectId ? { sourceSubjectId: options.sourceSubjectId } : {}),
      ...(options?.config ? { config: options.config } : {}),
    },
    requireAuth: true,
  });
}

export async function getQuizChallenge(roomCode: string) {
  return apiFetch<{ success: boolean; data: QuizChallengeData }>(
    `api/quiz-live/${encodeURIComponent(roomCode)}/challenge/`,
    { method: 'GET', requireAuth: false },
  );
}

export async function submitQuizChallenge(
  roomCode: string,
  payload: {
    displayName: string;
    guestToken?: string;
    elapsedTotalSec?: number;
    answers: Array<{
      questionIndex: number;
      selectedIndex: number | null;
      timeToAnswerSec?: number;
    }>;
  },
) {
  return apiFetch<{ success: boolean; data: QuizChallengeSubmitResponse }>(
    `api/quiz-live/${encodeURIComponent(roomCode)}/challenge/submit/`,
    {
      method: 'POST',
      body: payload,
      requireAuth: false,
    },
  );
}

export async function syncQuizMistakesToMemory(
  roomCode: string,
  payload: { missedTopics: string[]; quizTitle?: string },
) {
  return apiFetch<{ success: boolean; data: { savedNote: string } }>(
    `api/quiz-live/${encodeURIComponent(roomCode)}/sync-mistakes/`,
    {
      method: 'POST',
      body: payload,
      requireAuth: true,
    },
  );
}

export async function generateQuizQuestionsFromResource(
  resourceId: number | string,
  title?: string,
  timeLimit = 30,
  points = 1000
) {
  return apiFetch<{ success: boolean; data: { title: string; questions: any[] } }>('api/quiz-live/generate-questions/', {
    method: 'POST',
    body: { resource_id: resourceId, resourceId, title, timeLimit, points },
    requireAuth: true,
  });
}

export async function generateQuizQuestionsFromUpload(
  file: File,
  title?: string,
  timeLimit = 30,
  points = 1000
) {
  const formData = new FormData();
  if (title) formData.append('title', title);
  formData.append('timeLimit', String(timeLimit));
  formData.append('points', String(points));
  formData.append('file', file);

  return apiFetch<{ success: boolean; data: { title: string; questions: any[] } }>('api/quiz-live/generate-questions/', {
    method: 'POST',
    body: formData,
    requireAuth: true,
  });
}

export async function createQuizFromResource(
  resourceId: number | string,
  title: string,
  timeLimit = 30,
  points = 1000
) {
  return apiFetch<{ success: boolean; data: any }>('api/quiz-live/generate-and-create/', {
    method: 'POST',
    body: { resource_id: resourceId, resourceId, title, timeLimit, points },
    requireAuth: true,
  });
}

export async function createQuizFromUpload(
  file: File,
  title: string,
  timeLimit = 30,
  points = 1000
) {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('timeLimit', String(timeLimit));
  formData.append('points', String(points));
  formData.append('file', file);
  return apiFetch<{ success: boolean; data: any }>('api/quiz-live/generate-from-upload/', {
    method: 'POST',
    body: formData,
    requireAuth: true,
  });
}

export async function importQuizJson(title: string, file: File) {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('file', file);
  return apiFetch<{ success: boolean; data: any }>('api/quiz-live/import-json/', {
    method: 'POST',
    body: formData,
    requireAuth: true,
  });
}

export async function getQuizSessionByCode(roomCode: string) {
  return apiFetch<{ success: boolean; data: any }>(`api/quiz-live/${roomCode}/`, {
    method: 'GET',
    requireAuth: false,
  });
}

export async function getMyQuizSessions() {
  return apiFetch<{ success: boolean; data: any[] }>('api/quiz-live/my-sessions/', {
    method: 'GET',
    requireAuth: true,
  });
}

export function getQuizSocketUrl(roomCode: string, ticket?: string | null): string {
  const baseUrl = getApiBase();
  const wsBase = baseUrl.replace(/^http/, 'ws');
  let url = `${wsBase}/ws/quiz-live/${encodeURIComponent(roomCode)}/`;
  if (ticket) {
    url += `?ticket=${encodeURIComponent(ticket)}`;
  }
  return url;
}

export async function deleteQuizSession(roomCode: string) {
  return apiFetch<{ success: boolean }>(`api/quiz-live/${roomCode}/`, {
    method: 'DELETE',
    requireAuth: true,
  });
}

export async function resetQuizSession(roomCode: string) {
  return apiFetch<{ success: boolean }>(`api/quiz-live/${roomCode}/reset/`, {
    method: 'PATCH',
    requireAuth: true,
  });
}

export async function getQuizSessionHostDetails(roomCode: string) {
  return apiFetch<{
    success: boolean;
    data: {
      id: number;
      roomCode: string;
      title: string;
      status: string;
      mode?: QuizLiveMode;
      deliveryMode?: QuizLiveDeliveryMode;
      expiresAt?: string | null;
      config?: QuizLiveConfig;
      sourceSessionId?: number | null;
      sourceSubjectId?: number | null;
      questions: QuizLiveQuestionInput[];
      participants?: Array<{
        id: number;
        displayName: string;
        score: number;
        streak?: number;
        lives?: number | null;
        userId?: number;
      }>;
      participantCount: number;
    };
  }>(`api/quiz-live/${roomCode}/host/`, {
    method: 'GET',
    requireAuth: true,
  });
}

export async function getQuizParticipants(roomCode: string) {
  return apiFetch<{
    success: boolean;
    data: {
      participants: Array<{
        id: number;
        displayName: string;
        score: number;
        userId?: number;
      }>;
      participantCount: number;
    };
  }>(`api/quiz-live/${roomCode}/participants/`, {
    method: 'GET',
  });
}

export async function updateQuizQuestions(roomCode: string, questions: any[], title?: string) {
  return apiFetch<{
    success: boolean;
    data: {
      id: number;
      roomCode: string;
      title: string;
      questions: any[];
      status: string;
    };
  }>(`api/quiz-live/${roomCode}/questions/`, {
    method: 'PATCH',
    body: { questions, title },
    requireAuth: true,
  });
}

// ─── Quota ──────────────────────────────────────────────────────
export async function getQuota(): Promise<{ success: boolean; data: GenerationQuota }> {
  return apiFetch<{ success: boolean; data: GenerationQuota }>('api/sphera/quota/', {
    method: 'GET',
    requireAuth: true,
  });
}

// ─── Sphera Preferences & Settings ──────────────────────────────
export async function getSpheraPreferences(): Promise<{ success: boolean; data: SpheraPreferencesData }> {
  return apiFetch<{ success: boolean; data: SpheraPreferencesData }>('api/sphera/preferences/', {
    method: 'GET',
    requireAuth: true,
  });
}

export async function updateSpheraPreferences(
  updates: Partial<SpheraPreferencesData>
): Promise<{ success: boolean; data: SpheraPreferencesData }> {
  return apiFetch<{ success: boolean; data: SpheraPreferencesData }>('api/sphera/preferences/', {
    method: 'PATCH',
    body: updates,
    requireAuth: true,
  });
}

export async function getSpheraProfile(): Promise<{ success: boolean; data: SpheraProfileData }> {
  return apiFetch<{ success: boolean; data: SpheraProfileData }>('api/sphera/profile/', {
    method: 'GET',
    requireAuth: true,
  });
}

export async function getSpheraStats(): Promise<{ success: boolean; data: SpheraStatsData }> {
  return apiFetch<{ success: boolean; data: SpheraStatsData }>('api/sphera/stats/', {
    method: 'GET',
    requireAuth: true,
  });
}

// ─── Direct Server-Side PDF Export (Puppeteer) ──────────────────
export async function exportPdfFromBackend(
  type: 'fiche' | 'annale',
  data: unknown,
  sourceName?: string,
  signal?: AbortSignal,
  _retry = false,
): Promise<{ blob: Blob; filename: string }> {
  const url = `${API_BASE.replace(/\/$/, '')}/api/sphera/export-pdf/`;
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ type, data, sourceName }),
    credentials: 'include',
    signal,
  });

  if (!res.ok) {
    if (res.status === 401 && !_retry) {
      const newAccess = await refreshAccessTokenOnce();
      if (newAccess && newAccess !== 'TEMPORARY_ERROR') {
        return exportPdfFromBackend(type, data, sourceName, signal, true);
      }
      if (newAccess === 'TEMPORARY_ERROR') {
        throw new SpheraApiError(
          tApiErr("temporaryConnectionError"),
          503,
          'temporary_error',
        );
      }
      clearTokens();
    }
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const err = await res.json().catch(() => ({}));
      throw new SpheraApiError(translateSpheraApiError(err, res.status), res.status);
    }
    throw new SpheraApiError(tApiErr("pdfExportFailed", { status: res.status }), res.status);
  }

  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || `Sphera_${type === 'fiche' ? 'Fiche' : 'Annale'}.pdf`;

  return { blob, filename };
}

// ─── Proactive Revision Planner ─────────────────────────────────

export function getLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface StudySubjectItem {
  id: number;
  name: string;
  examDate: string | null;
  daysUntilExam: number | null;
  weight: number;
  color: string;
  status?: 'actif' | 'archive';
  archivedAt?: string | null;
  masteryScore?: number | null;
  readinessScore?: number;
  createdAt: string;
  sessionsCount: number;
  annalesCount?: number;
  sessions: Array<{ id: number; title: string; toolTypes: string[] }>;
  progress: { done: number; total: number; pct: number };
}

export interface ExamRadarItem {
  key: string;
  label: string;
  annaleCount: number;
  questionCount: number;
  annaleIds: number[];
  annaleTitles: string[];
  matchedSessionId: number | null;
  matchedSessionTitle: string | null;
  masteryScore: number | null;
  priority: 'high' | 'medium' | 'low';
}

export interface SubjectRecommendedAction {
  kind:
    | 'add_first_course'
    | 'cross_annale'
    | 'review_radar_hotspot'
    | 'create_recall_tool'
    | 'rebalance_new_course'
    | 'maintain_mastery';
  title: string;
  description: string;
  ctaLabel: string;
  targetSessionId?: number | null;
  targetAnnaleId?: number | null;
  suggestedTool?: 'fiche' | 'quiz' | 'flashcards' | 'mindmap';
}

export interface SubjectInsightsData {
  mode: 'exam' | 'continuous';
  readinessScore: number;
  readinessLabel: string;
  coverage: {
    totalCourses: number;
    coursesWithFiche: number;
    coursesWithRecall: number;
    uncoveredCourseIds: number[];
    uncoveredCourseTitles: string[];
  };
  annalesSummary: {
    totalAnnales: number;
    crossedAnnales: number;
    perAnnale: Array<{
      annaleId: number;
      isCrossed: boolean;
      citedCount: number;
      newCoursesSinceCorrection: number;
    }>;
  };
  examRadar: ExamRadarItem[];
  recommendedAction: SubjectRecommendedAction;
  computedAt: string;
}

export interface SubjectWorkspaceCourse {
  id: number;
  title: string;
  toolTypes: string[];
  chaptersCount: number;
  masteryScore: number | null;
  quizAttempts: number;
  isHotspot: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectWorkspaceAnnale {
  id: number;
  title: string;
  mode: string;
  isCrossed: boolean;
  citedCount: number;
  newCoursesSinceCorrection: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectAggregatedTool {
  key: string;
  toolType: string;
  title: string;
  sessionId: number;
  sessionTitle: string;
  artefactId?: number;
  createdAt: string;
}

export interface SubjectWorkspaceData {
  subject: {
    id: number;
    name: string;
    examDate: string | null;
    daysUntilExam: number | null;
    weight: number;
    color: string;
    status: 'actif' | 'archive';
    archivedAt: string | null;
    createdAt: string;
  };
  insights: SubjectInsightsData | null;
  courses: SubjectWorkspaceCourse[];
  annales: SubjectWorkspaceAnnale[];
  allTools: SubjectAggregatedTool[];
  nextTask: RevisionTaskItem | null;
  chatThreads: ChatThreadItem[];
}

export interface RevisionTaskItem {
  id: number;
  planId: number;
  subjectId: number;
  sessionId: number | null;
  sessionTitle: string | null;
  scheduledDate: string;
  phase: 'decouverte' | 'ancrage' | 'validation';
  actionType: 'fiche' | 'flashcards' | 'quiz' | 'annale' | 'relecture';
  chapterTitle: string | null;
  label: string;
  estimatedMinutes: number;
  isDone: boolean;
  completedAt: string | null;
  position: number;
  isReady: boolean;
  subject: {
    id: number;
    name: string;
    color: string;
    examDate: string | null;
    weight: number;
  } | null;
}

export interface RevisionDayGroup {
  date: string;
  isToday: boolean;
  isPast: boolean;
  tasks: RevisionTaskItem[];
  doneCount: number;
  totalCount: number;
}

export interface RevisionPlanData {
  id: number;
  startDate: string;
  endDate: string;
  dailyLoad: number;
  restDays: number[];
  status: string;
  generatedAt: string;
  totalTasks: number;
  completedTasks: number;
  overdueCount: number;
  completionPct: number;
  days: RevisionDayGroup[];
}

export interface PlannerTodayData {
  hasPlan: boolean;
  planId?: number;
  subjectsCount: number;
  date: string;
  tasks: RevisionTaskItem[];
  overdueCount: number;
  nextStudyDate?: string | null;
  upcomingExams: Array<{
    id: number;
    name: string;
    color: string;
    examDate: string;
    daysUntilExam: number;
  }>;
  planProgress: { completed: number; total: number; pct: number } | null;
}

export async function getPlannerSubjects(): Promise<{ success: boolean; data: StudySubjectItem[] }> {
  const date = getLocalIsoDate();
  return apiFetch(`api/sphera/planner/subjects/?date=${encodeURIComponent(date)}`, {
    method: 'GET',
    requireAuth: true,
  });
}

export async function createPlannerSubject(payload: {
  name: string;
  examDate?: string | null;
  weight?: number;
  color?: string;
  sessionIds?: number[];
}): Promise<{ success: boolean; data: any }> {
  return apiFetch('api/sphera/planner/subjects/', {
    method: 'POST',
    body: payload,
    requireAuth: true,
  });
}

export async function updatePlannerSubject(
  id: number | string,
  payload: {
    name?: string;
    examDate?: string | null;
    weight?: number;
    color?: string;
    sessionIds?: number[];
  },
): Promise<{ success: boolean; data: any }> {
  return apiFetch(`api/sphera/planner/subjects/${toHashId(id)}/`, {
    method: 'PATCH',
    body: payload,
    requireAuth: true,
  });
}

export async function deletePlannerSubject(id: number | string): Promise<{ success: boolean }> {
  return apiFetch(`api/sphera/planner/subjects/${toHashId(id)}/`, {
    method: 'DELETE',
    requireAuth: true,
  });
}

export async function getSubjectWorkspace(
  subjectId: number | string,
): Promise<{ success: boolean; data: SubjectWorkspaceData }> {
  const date = getLocalIsoDate();
  return apiFetch(`api/sphera/planner/subjects/${toHashId(subjectId)}/workspace/?date=${encodeURIComponent(date)}`, {
    method: 'GET',
    requireAuth: true,
  });
}

export async function refreshSubjectInsights(
  subjectId: number | string,
): Promise<{ success: boolean; data: SubjectInsightsData }> {
  const date = getLocalIsoDate();
  return apiFetch(`api/sphera/planner/subjects/${toHashId(subjectId)}/insights/refresh/`, {
    method: 'POST',
    body: { date },
    requireAuth: true,
  });
}

export async function archivePlannerSubject(
  subjectId: number | string,
  status?: 'actif' | 'archive',
): Promise<{ success: boolean; data: { id: number; status: 'actif' | 'archive'; archivedAt: string | null } }> {
  return apiFetch(`api/sphera/planner/subjects/${toHashId(subjectId)}/archive/`, {
    method: 'PATCH',
    body: status ? { status } : {},
    requireAuth: true,
  });
}

export async function crossAnnaleWithSubject(
  annaleId: number | string,
  options?: { mode?: 'complete' | 'rapide'; subjectId?: number },
): Promise<{ success: boolean; data: { id: number; crossedCourseCount?: number } }> {
  return apiFetch(`api/sphera/annales/${toHashId(annaleId)}/cross-with-subject/`, {
    method: 'POST',
    body: options ?? {},
    requireAuth: true,
  });
}

export async function getSubjectChatThreads(
  subjectId: number | string,
): Promise<{ success: boolean; data: ChatThreadItem[] }> {
  return apiFetch(`api/sphera/subjects/${toHashId(subjectId)}/threads/`, {
    method: 'GET',
    requireAuth: true,
  });
}

export async function createSubjectChatThread(
  subjectId: number | string,
  title?: string,
): Promise<{ success: boolean; data: ChatThreadItem }> {
  return apiFetch(`api/sphera/subjects/${toHashId(subjectId)}/threads/`, {
    method: 'POST',
    body: title ? { title } : {},
    requireAuth: true,
  });
}

// ─── Proactive Companion Briefing & Layer-3 Initiatives ────────────────────────

export interface CompanionInitiativeItem {
  id: number;
  kind:
    | 'prep_tool_ready'
    | 'prep_tool_prompt'
    | 'daily_task'
    | 'radar_hotspot'
    | 'cross_annale'
    | 'exam_countdown'
    | string;
  status: 'pending' | 'ready' | 'accepted' | 'dismissed' | 'expired' | string;
  title: string;
  message: string;
  ctaLabel: string;
  targetUrl: string | null;
  subjectId: number | null;
  sessionId: number | null;
  annaleId: number | null;
  taskId: number | null;
  requiresGeneration: boolean;
  creditCost: number;
  createdAt: string;
  actedAt: string | null;
}

export interface CompanionBriefingData {
  initiative: CompanionInitiativeItem | null;
  recentInitiatives: CompanionInitiativeItem[];
  proactiveSettings: {
    enabled: boolean;
    weeklyCap: number;
    usedThisWeek: number;
  };
}

export async function getCompanionBriefing(): Promise<{
  success: boolean;
  data: CompanionBriefingData;
}> {
  const date = getLocalIsoDate();
  return apiFetch(`api/sphera/companion/briefing/?date=${encodeURIComponent(date)}`, {
    method: 'GET',
    requireAuth: true,
  });
}

export async function acceptCompanionInitiative(
  initiativeId: number | string,
): Promise<{
  success: boolean;
  data: {
    initiative: CompanionInitiativeItem;
    targetUrl: string | null;
    summary: string;
  };
}> {
  return apiFetch(`api/sphera/companion/initiatives/${toHashId(initiativeId)}/accept/`, {
    method: 'POST',
    body: {},
    requireAuth: true,
  });
}

export async function dismissCompanionInitiative(
  initiativeId: number | string,
): Promise<{
  success: boolean;
  data: CompanionBriefingData;
}> {
  const date = getLocalIsoDate();
  return apiFetch(`api/sphera/companion/initiatives/${toHashId(initiativeId)}/dismiss/`, {
    method: 'POST',
    body: { date },
    requireAuth: true,
  });
}

export async function linkSessionToSubject(
  sessionId: number | string,
  subjectId: number | null,
  sessionType: 'session' | 'annale' = 'session',
): Promise<{ success: boolean; data: { sessionId: number; subjectId: number | null } }> {
  return apiFetch(`api/sphera/planner/sessions/${toHashId(sessionId)}/subject/`, {
    method: 'PATCH',
    body: { subjectId, sessionType },
    requireAuth: true,
  });
}

export async function getPlannerToday(): Promise<{ success: boolean; data: PlannerTodayData }> {
  const date = getLocalIsoDate();
  return apiFetch(`api/sphera/planner/today/?date=${encodeURIComponent(date)}`, {
    method: 'GET',
    requireAuth: true,
  });
}

export async function getPlannerPlan(): Promise<{ success: boolean; data: RevisionPlanData | null }> {
  const date = getLocalIsoDate();
  return apiFetch(`api/sphera/planner/plan/?date=${encodeURIComponent(date)}`, {
    method: 'GET',
    requireAuth: true,
  });
}

export async function generatePlannerPlan(options?: {
  dailyLoad?: number;
  restDays?: number[];
  startDate?: string;
  endDate?: string;
}): Promise<{ success: boolean; data: RevisionPlanData }> {
  return apiFetch('api/sphera/planner/plan/generate/', {
    method: 'POST',
    body: {
      startDate: getLocalIsoDate(),
      ...options,
    },
    requireAuth: true,
  });
}

export async function rebalancePlannerPlan(options?: {
  dailyLoad?: number;
  restDays?: number[];
}): Promise<{ success: boolean; data: RevisionPlanData }> {
  return apiFetch('api/sphera/planner/plan/rebalance/', {
    method: 'POST',
    body: {
      date: getLocalIsoDate(),
      ...options,
    },
    requireAuth: true,
  });
}

export async function togglePlannerTask(
  taskId: number,
  isDone: boolean,
): Promise<{ success: boolean; data: RevisionTaskItem }> {
  return apiFetch(`api/sphera/planner/tasks/${taskId}/`, {
    method: 'PATCH',
    body: { isDone },
    requireAuth: true,
  });
}

// ─── Cross-Device Study Progress Persistence ────────────────────

export interface StudyProgressData {
  sessionId: number;
  masteredChapters: Record<string, boolean>;
  masteredMindmapNodes: Record<string, boolean>;
  lastQuizScore: number | null;
  quizAttempts: number;
  flashcardsMastered: number;
  flashcardsTotal: number;
  updatedAt?: string;
}

export async function getSessionStudyProgress(
  sessionId: string | number,
): Promise<{ success: boolean; data: StudyProgressData }> {
  return apiFetch(`api/sphera/planner/progress/${sessionId}/`, {
    method: 'GET',
    requireAuth: true,
  });
}

export async function saveSessionStudyProgress(
  sessionId: string | number,
  patch: {
    masteredChapters?: Record<string, boolean>;
    masteredMindmapNodes?: Record<string, boolean>;
    lastQuizScore?: number | null;
    incrementQuizAttempt?: boolean;
    flashcardsMastered?: number;
    flashcardsTotal?: number;
  },
): Promise<{ success: boolean; data: StudyProgressData }> {
  return apiFetch(`api/sphera/planner/progress/${sessionId}/`, {
    method: 'PATCH',
    body: patch,
    requireAuth: true,
  });
}

// ─── Help Center: Feedback & Reviews ────────────────────────────

export interface SpheraFeedbackReceipt {
  id: number;
  app: 'campus' | 'sphera';
  category: 'bug' | 'idea' | 'ux' | 'support' | 'other';
  status: string;
  created_at: string;
}

export interface SpheraReviewResponse {
  id: number;
  app: 'campus' | 'sphera';
  rating: number;
  comment: string;
  allow_public_testimonial: boolean;
  is_featured: boolean;
  created_at: string;
  updated_at: string;
}

export async function submitSpheraFeedback(payload: {
  app: 'campus' | 'sphera';
  category: 'bug' | 'idea' | 'ux' | 'support' | 'other';
  subject?: string;
  message: string;
  name?: string;
  email?: string;
  page_url?: string;
  app_version?: string;
  user_agent?: string;
}) {
  return apiFetch<{ success: boolean; data: SpheraFeedbackReceipt }>('api/feedback/', {
    method: 'POST',
    body: payload,
  });
}

export async function getMySpheraReview(app: 'campus' | 'sphera' = 'sphera') {
  const res = await apiFetch<{ success: boolean; data: SpheraReviewResponse | null }>(
    `api/feedback/my-review/?app=${encodeURIComponent(app)}`,
    { method: 'GET', requireAuth: true },
  );
  return res?.data ?? null;
}

export async function submitSpheraReview(payload: {
  app: 'campus' | 'sphera';
  rating: number;
  comment?: string;
  allow_public_testimonial?: boolean;
}) {
  const res = await apiFetch<{ success: boolean; data: SpheraReviewResponse }>('api/feedback/review/', {
    method: 'POST',
    body: payload,
    requireAuth: true,
  });
  return res?.data ?? null;
}

// ─── Campus Resource Handoff ────────────────────────────────────

export interface HandoffStudySessionResult {
  id: number;
  tool_types?: string[];
  source_filename?: string;
}

export interface HandoffQuizLiveResult {
  id: number;
  roomCode: string;
  title: string;
}

export async function generateStudyFromResource(payload: {
  resource_id?: string | number;
  sphere_file_id?: string | number;
  tool_types: Array<'fiche' | 'quiz' | 'flashcards' | 'mindmap' | 'audio'>;
}): Promise<{ data: HandoffStudySessionResult; cached?: boolean }> {
  const res = await apiFetch<{ success: boolean; data: HandoffStudySessionResult; cached?: boolean }>(
    'api/sphera/generate/from-resource/',
    {
      method: 'POST',
      body: payload,
      requireAuth: true,
    },
  );
  return { data: res.data, cached: res.cached };
}

export async function generateAnnaleFromResource(payload: {
  resource_id: string | number;
  mode?: 'complete' | 'rapide';
  init_only?: boolean;
  cours_resource_id?: string | number;
}): Promise<{ data: HandoffStudySessionResult; cached?: boolean }> {
  const res = await apiFetch<{ success: boolean; data: HandoffStudySessionResult; cached?: boolean }>(
    'api/sphera/generate/annale/',
    {
      method: 'POST',
      body: payload,
      requireAuth: true,
    },
  );
  return { data: res.data, cached: res.cached };
}

export async function createQuizLiveFromResource(payload: {
  resource_id: string | number;
  title?: string;
}): Promise<HandoffQuizLiveResult> {
  const res = await apiFetch<{ success: boolean; data: HandoffQuizLiveResult }>(
    'api/quiz-live/generate-and-create/',
    {
      method: 'POST',
      body: payload,
      requireAuth: true,
    },
  );
  return res.data;
}


