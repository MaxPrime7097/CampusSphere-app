/**
 * Frontend Growth Attribution, Referral & Public Share Client for Sphera.
 *
 * - Captures `?ref=`, `?utm_source=`, `?utm_medium=`, `?utm_campaign=` on any landing route
 * - Persists attribution for 30 days in localStorage so signup 3 days later still credits the inviter
 * - Claims attribution once authenticated (Email signup, Google OAuth, or CampusSphere SSO)
 * - Records lightweight funnel events (`visit`, `download_click`, `share_view`, `share_click`)
 */

import { isNativePlatform } from '@cs/mobile';
import { API_BASE, getToken } from '../services/spheraApi';
import { detectOS, isStandaloneMode } from './platform';

const ATTRIBUTION_KEY = 'sphera_growth_attribution_v1';
const SESSION_HASH_KEY = 'sphera_growth_session_hash_v1';
const CLAIMED_USER_KEY = 'sphera_growth_claimed_user_v1';
const MY_REF_CODE_KEY = 'sphera_my_referral_code_v1';
const MY_GROWTH_SUMMARY_KEY = 'sphera_my_growth_summary_v1';
const ATTRIBUTION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

let memoryGrowthSummary: UserGrowthSummary | null = null;

export interface StoredAttribution {
  refCode?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  capturedAt: number;
}

export interface InviterPreview {
  valid: boolean;
  code: string;
  kind: 'ambassador' | 'student' | null;
  inviterName: string | null;
  campus: string | null;
  channel: string | null;
  bonusAmount: number;
}

export interface UserGrowthSummary {
  referral_code: string;
  share_url: string;
  whatsapp_url: string;
  bonus_generations: number;
  bonus_per_referral: number;
  monthly_cap: number;
  rewarded_this_month: number;
  remaining_rewards_this_month: number;
  total_invited: number;
  total_activated: number;
  total_bonus_earned: number;
  referred_by_name: string | null;
}

export interface PublicSharedPayload {
  id: number | string;
  hash_id: string;
  kind: 'session' | 'annale';
  mode?: string;
  title: string;
  source_filename: string;
  tool_types?: string[];
  content: Record<string, unknown>;
  fiche_content?: Record<string, unknown> | null;
  artefacts?: Array<{
    id: number | string;
    type: string;
    title: string;
    subtitle?: string | null;
    content: unknown;
    target_chapter?: string | null;
    created_at?: string;
  }>;
  subject?: { name: string; color?: string | null } | null;
  shared_by: {
    name: string;
    referral_code: string | null;
  };
  created_at: string;
}

export function detectGrowthPlatform(): string {
  if (isNativePlatform()) return 'android_apk';
  const os = detectOS();
  if (os === 'ios') return isStandaloneMode() ? 'ios_pwa' : 'ios_web';
  if (os === 'android') return isStandaloneMode() ? 'android_pwa' : 'android_web';
  return 'desktop';
}

function getOrCreateSessionHash(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_HASH_KEY);
    if (existing) return existing;
    const next = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_HASH_KEY, next);
    return next;
  } catch {
    return `s_${Date.now().toString(36)}`;
  }
}

export function getStoredAttribution(): StoredAttribution | null {
  try {
    const raw = localStorage.getItem(ATTRIBUTION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAttribution;
    if (!parsed || typeof parsed.capturedAt !== 'number') return null;
    if (Date.now() - parsed.capturedAt > ATTRIBUTION_TTL_MS) {
      localStorage.removeItem(ATTRIBUTION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveAttribution(patch: Omit<StoredAttribution, 'capturedAt'>): StoredAttribution {
  const existing = getStoredAttribution();
  const merged: StoredAttribution = {
    refCode: patch.refCode || existing?.refCode,
    utmSource: patch.utmSource || existing?.utmSource,
    utmMedium: patch.utmMedium || existing?.utmMedium,
    utmCampaign: patch.utmCampaign || existing?.utmCampaign,
    capturedAt: Date.now(),
  };
  try {
    localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
  return merged;
}

export function captureAttributionFromUrl(): StoredAttribution | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const rawRef = params.get('ref') || params.get('r') || '';
  const utmSource = params.get('utm_source') || '';
  const utmMedium = params.get('utm_medium') || '';
  const utmCampaign = params.get('utm_campaign') || '';

  const cleanRef = rawRef.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (cleanRef || utmSource || utmMedium || utmCampaign) {
    return saveAttribution({
      refCode: cleanRef || undefined,
      utmSource: utmSource.trim() || undefined,
      utmMedium: utmMedium.trim() || undefined,
      utmCampaign: utmCampaign.trim() || undefined,
    });
  }
  return getStoredAttribution();
}

export function getCachedMyReferralCode(): string | null {
  try {
    return localStorage.getItem(MY_REF_CODE_KEY) || null;
  } catch {
    return null;
  }
}

export function cacheMyReferralCode(code: string | null): void {
  try {
    if (code) localStorage.setItem(MY_REF_CODE_KEY, code);
  } catch {
    // ignore
  }
}

export function clearGrowthCache(): void {
  memoryGrowthSummary = null;
  try {
    localStorage.removeItem(MY_REF_CODE_KEY);
    localStorage.removeItem(MY_GROWTH_SUMMARY_KEY);
    localStorage.removeItem(CLAIMED_USER_KEY);
  } catch {
    // ignore
  }
}

export function buildPublicShareUrl(
  kind: 'session' | 'annale',
  hashId: string | number,
  refCode?: string | null,
): string {
  const base =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://sphera.campussphere.app';
  const prefix = kind === 'annale' ? 'a' : 's';
  const code = refCode || getCachedMyReferralCode();
  const qs = code ? `?ref=${encodeURIComponent(code)}` : '';
  return `${base.replace(/\/$/, '')}/${prefix}/${hashId}${qs}`;
}

export async function trackGrowthEvent(
  eventType: 'visit' | 'download_click' | 'share_view' | 'share_click',
  overrides?: { refCode?: string | null; utmSource?: string | null; path?: string },
): Promise<void> {
  try {
    const stored = getStoredAttribution();
    const payload = {
      event_type: eventType,
      ref_code: overrides?.refCode ?? stored?.refCode ?? null,
      session_hash: getOrCreateSessionHash(),
      utm_source: overrides?.utmSource ?? stored?.utmSource ?? null,
      utm_medium: stored?.utmMedium ?? null,
      utm_campaign: stored?.utmCampaign ?? null,
      platform: detectGrowthPlatform(),
      path:
        overrides?.path ??
        (typeof window !== 'undefined' ? window.location.pathname.slice(0, 200) : '/'),
    };
    await fetch(`${API_BASE.replace(/\/$/, '')}/api/sphera/growth/events/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    // Never interrupt UX on analytics errors
  }
}

export async function lookupInviterByRef(code: string): Promise<InviterPreview | null> {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (clean.length < 2) return null;
  try {
    const res = await fetch(
      `${API_BASE.replace(/\/$/, '')}/api/sphera/growth/ref/${encodeURIComponent(clean)}/`,
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: InviterPreview };
    return json.data?.valid ? json.data : null;
  } catch {
    return null;
  }
}

export async function claimStoredAttributionIfAuthenticated(userId?: number | null): Promise<void> {
  const token = getToken();
  if (!token) return;

  const userKey = userId ? String(userId) : 'auth';
  try {
    if (localStorage.getItem(CLAIMED_USER_KEY) === userKey) return;
  } catch {
    // ignore
  }

  const stored = getStoredAttribution();
  try {
    const res = await fetch(`${API_BASE.replace(/\/$/, '')}/api/sphera/growth/claim-attribution/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ref_code: stored?.refCode ?? null,
        utm_source: stored?.utmSource ?? null,
        utm_medium: stored?.utmMedium ?? null,
        utm_campaign: stored?.utmCampaign ?? null,
        platform: detectGrowthPlatform(),
      }),
    });
    if (res.ok) {
      try {
        localStorage.setItem(CLAIMED_USER_KEY, userKey);
      } catch {
        // ignore
      }
    }
  } catch {
    // Non-blocking
  }
}

export function getCachedGrowthSummary(): UserGrowthSummary | null {
  if (memoryGrowthSummary) return memoryGrowthSummary;
  try {
    const raw = localStorage.getItem(MY_GROWTH_SUMMARY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserGrowthSummary | null;
    if (parsed && parsed.referral_code) {
      memoryGrowthSummary = parsed;
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function getMyGrowthSummary(): Promise<UserGrowthSummary | null> {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE.replace(/\/$/, '')}/api/sphera/growth/me/`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: UserGrowthSummary };
    if (json.data?.referral_code) {
      memoryGrowthSummary = json.data;
      cacheMyReferralCode(json.data.referral_code);
      try {
        localStorage.setItem(MY_GROWTH_SUMMARY_KEY, JSON.stringify(json.data));
      } catch {
        // ignore
      }
    }
    return json.data ?? null;
  } catch {
    return null;
  }
}

export async function getPublicSharedItem(
  kind: 'session' | 'annale',
  id: string,
): Promise<PublicSharedPayload> {
  const segment = kind === 'annale' ? 'annales' : 'sessions';
  const res = await fetch(
    `${API_BASE.replace(/\/$/, '')}/api/sphera/public/${segment}/${encodeURIComponent(id)}/`,
  );
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? 'Ce lien de partage est introuvable ou privé.'
        : 'Impossible de charger ce cours partagé.',
    );
  }
  const json = (await res.json()) as { data?: PublicSharedPayload };
  if (!json.data) throw new Error('Données de partage invalides.');
  return json.data;
}
