import React, { useState, useEffect } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { LanguageSwitcher } from '@cs/i18n'
import { useTranslation } from 'react-i18next'
import { X, User, Sliders, Sparkle as Sparkles, Stack as Layers, ChartPie as PieChart, SunHorizon as SunMoon, ArrowSquareOut as ExternalLink, ArrowLeft, CaretRight, Check, Spinner as Loader2, Question as HelpCircle, Clock, ChatCircle as MessageSquare, Globe, Gauge, Info, Brain, Plus, CalendarBlank, WarningCircle, Trash, Bell } from "@phosphor-icons/react";
import {
  getSpheraPreferences,
  updateSpheraPreferences,
  getSpheraProfile,
  getSpheraStats,
  getQuota,
  getChatLearningMemory,
  updateChatLearningMemory,
  getCompanionBriefing,
  type SpheraPreferencesData,
  type SpheraProfileData,
  type SpheraStatsData,
  type GenerationQuota,
  type LearningMemorySnapshot,
  type CompanionBriefingData,
} from '../../services/spheraApi'
import { applyTheme, getSavedTheme, type SpheraTheme } from '../../utils/theme'
import { formatStudyYear, formatFaculty, formatUniversity } from '../../utils/profileMetadata'
import { ActivityStreakGrid } from './ActivityStreakGrid'
import { SPHERA_DRAWER_MODAL_BASE, SpheraDrawerHandle } from '../shared/SpheraDrawerModal'
import { APP_VERSION } from '../../lib/appVersion'
import { usePushNotifications } from '../../hooks/usePushNotifications'
import { openInstallAppGuide } from '../../hooks/usePwaInstall'
import { useSpheraAuth } from '../../contexts/SpheraAuthContext'
import { ReferralCard } from '../growth/ReferralCard'

interface SettingsMemoryCache {
  userId: number | null
  prefs: SpheraPreferencesData | null
  profile: SpheraProfileData | null
  stats: SpheraStatsData | null
  quota: GenerationQuota | null
  memory: LearningMemorySnapshot | null
}

const settingsCache: SettingsMemoryCache = {
  userId: null,
  prefs: null,
  profile: null,
  stats: null,
  quota: null,
  memory: null,
}

interface SpheraSettingsModalProps {
  isOpen: boolean
  onClose: () => void
  initialTab?: 'profile' | 'generation' | 'tools' | 'quota' | 'stats' | 'notifications' | 'appearance'
}

type TabType = 'profile' | 'generation' | 'tools' | 'quota' | 'stats' | 'notifications' | 'appearance'

export const SpheraSettingsModal: React.FC<SpheraSettingsModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'profile',
}) => {
  const { t } = useTranslation('settings')
  const { user: authUser } = useSpheraAuth()
  const [activeTab, setActiveTab] = useState<TabType>(initialTab)
  const [mobileView, setMobileView] = useState<'menu' | 'detail'>(initialTab === 'profile' ? 'menu' : 'detail')
  const [profileImgError, setProfileImgError] = useState(false)
  const {
    pushState,
    prefs: notifPrefs,
    isBusy: pushBusy,
    enablePush,
    disablePush,
    togglePref: toggleNotifPref,
  } = usePushNotifications(isOpen)

  const NAV_ITEMS: { id: TabType; label: string; icon: React.FC<{ className?: string }>; desc: string; accent: string }[] = [
    { id: 'profile', label: t('nav.profile.label'), icon: User, desc: t('nav.profile.desc'), accent: 'bg-sphera-green/12 text-sphera-green' },
    { id: 'generation', label: t('nav.generation.label'), icon: Sparkles, desc: t('nav.generation.desc'), accent: 'bg-purple-500/15 text-purple-300' },
    { id: 'tools', label: t('nav.tools.label'), icon: Layers, desc: t('nav.tools.desc'), accent: 'bg-cyan-500/15 text-cyan-300' },
    { id: 'quota', label: t('nav.quota.label'), icon: PieChart, desc: t('nav.quota.desc'), accent: 'bg-emerald-500/15 text-emerald-300' },
    { id: 'stats', label: t('nav.stats.label'), icon: Gauge, desc: t('nav.stats.desc'), accent: 'bg-amber-500/15 text-amber-300' },
    { id: 'notifications', label: t('nav.notifications.label'), icon: Bell, desc: t('nav.notifications.desc'), accent: 'bg-rose-500/15 text-rose-300' },
    { id: 'appearance', label: t('nav.appearance.label'), icon: SunMoon, desc: t('nav.appearance.desc'), accent: 'bg-blue-500/15 text-blue-300' },
  ]

  const MOBILE_GROUPS: { title: string; ids: TabType[] }[] = [
    { title: 'Compte & Activité', ids: ['quota', 'stats'] },
    { title: 'Intelligence & Révisions', ids: ['generation', 'tools'] },
    { title: 'Application', ids: ['notifications', 'appearance'] },
  ]

  const getProfileInitials = () => {
    const first = (profile?.first_name || '').trim()
    const last = (profile?.last_name || '').trim()
    if (first && last) return `${first[0]}${last[0]}`.toUpperCase()
    if (first) return first.slice(0, 2).toUpperCase()
    const uname = (profile?.username || '').trim()
    if (uname) {
      const parts = uname.split(/[\s._-]+/).filter(Boolean)
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      return uname.slice(0, 2).toUpperCase()
    }
    return 'US'
  }

  const TAB_CONFIG: Record<TabType, { title: string; desc: string }> = {
    profile: {
      title: t('tabs.profile.title'),
      desc: t('tabs.profile.desc'),
    },
    generation: {
      title: t('tabs.generation.title'),
      desc: t('tabs.generation.desc'),
    },
    tools: {
      title: t('tabs.tools.title'),
      desc: t('tabs.tools.desc'),
    },
    quota: {
      title: t('tabs.quota.title'),
      desc: t('tabs.quota.desc'),
    },
    stats: {
      title: t('tabs.stats.title'),
      desc: t('tabs.stats.desc'),
    },
    notifications: {
      title: t('tabs.notifications.title'),
      desc: t('tabs.notifications.desc'),
    },
    appearance: {
      title: t('tabs.appearance.title'),
      desc: t('tabs.appearance.desc'),
    },
  }
  const cachedForCurrentUser = settingsCache.userId === (authUser?.id ?? null)
  const fallbackProfile: SpheraProfileData | null = authUser
    ? {
        id: authUser.id,
        username: authUser.username,
        first_name: authUser.first_name || '',
        last_name: authUser.last_name || '',
        full_name: `${authUser.first_name || ''} ${authUser.last_name || ''}`.trim() || authUser.username,
        avatar: authUser.avatar || null,
        university: '',
        faculty: '',
        study_year: '',
        edit_url: 'https://campussphere.app/settings/profile',
      }
    : null

  const [prefs, setPrefs] = useState<SpheraPreferencesData | null>(() =>
    cachedForCurrentUser ? settingsCache.prefs : null,
  )
  const [profile, setProfile] = useState<SpheraProfileData | null>(() =>
    cachedForCurrentUser ? (settingsCache.profile ?? fallbackProfile) : fallbackProfile,
  )
  const [stats, setStats] = useState<SpheraStatsData | null>(() =>
    cachedForCurrentUser ? settingsCache.stats : null,
  )
  const [quota, setQuota] = useState<GenerationQuota | null>(() =>
    cachedForCurrentUser ? settingsCache.quota : null,
  )
  const [memory, setMemory] = useState<LearningMemorySnapshot | null>(() =>
    cachedForCurrentUser ? settingsCache.memory : null,
  )
  const [briefingInfo, setBriefingInfo] = useState<CompanionBriefingData | null>(null)
  const [newMemoryNote, setNewMemoryNote] = useState('')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)

  // Sync tab with initialTab when opening & refresh slices independently without blocking the UI
  useEffect(() => {
    if (!isOpen) return
    setActiveTab(initialTab)
    setMobileView(initialTab === 'profile' ? 'menu' : 'detail')
    setProfileImgError(false)

    const currentUserId = authUser?.id ?? null
    if (settingsCache.userId !== currentUserId) {
      settingsCache.userId = currentUserId
      settingsCache.prefs = null
      settingsCache.profile = null
      settingsCache.stats = null
      settingsCache.quota = null
      settingsCache.memory = null
      setPrefs(null)
      setProfile(fallbackProfile)
      setStats(null)
      setQuota(null)
      setMemory(null)
    }

    let cancelled = false
    setIsRefreshing(true)

    const tasks = [
      getSpheraPreferences()
        .then((res) => {
          if (cancelled || !res.data) return
          settingsCache.prefs = res.data
          setPrefs(res.data)
          if (res.data.theme === 'clair' || res.data.theme === 'sombre') {
            applyTheme(res.data.theme)
          }
        })
        .catch(() => {}),
      getSpheraProfile()
        .then((res) => {
          if (cancelled || !res.data) return
          settingsCache.profile = res.data
          setProfile(res.data)
        })
        .catch(() => {}),
      getSpheraStats()
        .then((res) => {
          if (cancelled || !res.data) return
          settingsCache.stats = res.data
          setStats(res.data)
        })
        .catch(() => {}),
      getQuota()
        .then((res) => {
          if (cancelled || !res.data) return
          settingsCache.quota = res.data
          setQuota(res.data)
        })
        .catch(() => {}),
      getChatLearningMemory()
        .then((res) => {
          if (cancelled || !res.data) return
          settingsCache.memory = res.data
          setMemory(res.data)
        })
        .catch(() => {}),
      getCompanionBriefing()
        .then((res) => {
          if (cancelled || !res.data) return
          setBriefingInfo(res.data)
        })
        .catch(() => {}),
    ]

    void Promise.allSettled(tasks).finally(() => {
      if (!cancelled) setIsRefreshing(false)
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab, authUser?.id])

  const handleUpdateMemory = async (patch: { enabled?: boolean; learningNotes?: string[] }) => {
    if (!memory) return
    const prev = memory
    setMemory({
      ...memory,
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.learningNotes !== undefined ? { learningNotes: patch.learningNotes } : {}),
    })
    setIsSaving(true)
    setSaveSuccess(false)
    try {
      const res = await updateChatLearningMemory(patch)
      if (res?.data) {
        settingsCache.memory = res.data
        setMemory(res.data)
      }
      window.dispatchEvent(new CustomEvent('sphera:memory-updated'))
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 2500)
    } catch (err) {
      console.error('[sphera-settings] Failed to update learning memory:', err)
      setMemory(prev)
    } finally {
      setIsSaving(false)
    }
  }

  const handleAddMemoryNote = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newMemoryNote.trim()
    if (!trimmed || !memory || memory.learningNotes.length >= 10) return
    setNewMemoryNote('')
    await handleUpdateMemory({ learningNotes: [...memory.learningNotes, trimmed] })
  }

  const handleUpdatePreference = async (updates: Partial<SpheraPreferencesData>) => {
    // Optimistic state update
    setPrefs((prev) => (prev ? { ...prev, ...updates } : null))
    setIsSaving(true)
    setSaveSuccess(false)

    // If theme changed, apply immediately
    if (updates.theme) {
      applyTheme(updates.theme as SpheraTheme)
    }

    try {
      const res = await updateSpheraPreferences(updates)
      if (res.data) {
        settingsCache.prefs = res.data
        setPrefs(res.data)
      }
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 2500)
    } catch (err) {
      console.error('[sphera-settings] Failed to save preference update:', err)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 transition-opacity animate-in fade-in duration-200" />
        <Dialog.Content className={`${SPHERA_DRAWER_MODAL_BASE} bg-sphera-surface sm:max-w-4xl max-sm:h-[90dvh] sm:h-[85vh] md:h-[82vh] sm:max-h-[760px] md:flex-row`}>
          <SpheraDrawerHandle className="bg-sphera-surface-2" />
          {/* ── DESKTOP SIDEBAR (md+) ── */}
          <div className="hidden md:flex md:w-64 flex-col border-r border-sphera-border bg-sphera-surface-2 shrink-0 p-4 justify-between select-none">
            <div className="space-y-4">
              {/* Modal Brand Header */}
              <div className="flex items-center gap-2.5 px-2 py-1">
                <div className="w-8 h-8 rounded-lg bg-sphera-green/10 border border-sphera-green/30 flex items-center justify-center text-sphera-green shrink-0">
                  <Sliders className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <Dialog.Title className="text-sm font-semibold text-white tracking-tight leading-tight">
                    Paramètres
                  </Dialog.Title>
                  <Dialog.Description className="text-[10px] text-sphera-text-muted truncate">
                    Configuration Sphera
                  </Dialog.Description>
                </div>
              </div>

              {/* Vertical Navigation Items */}
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const isActive = activeTab === item.id
                  const Icon = item.icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-all text-left group ${
                        isActive
                          ? 'bg-sphera-green/15 text-sphera-green border border-sphera-green/30 font-semibold shadow-sm'
                          : 'text-sphera-text-muted hover:text-white hover:bg-sphera-surface border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive ? 'text-sphera-green' : 'text-sphera-text-muted group-hover:text-white'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="truncate">{item.label}</div>
                        <div
                          className={`text-[10px] truncate font-normal ${
                            isActive ? 'text-sphera-green/75' : 'text-sphera-text-muted/75'
                          }`}
                        >
                          {item.desc}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </nav>
            </div>

            {/* Desktop Sidebar Footer */}
            <div className="pt-3 border-t border-sphera-border/70 text-[11px] text-sphera-text-muted flex items-center justify-between px-2">
              <span className="font-mono text-[10px]">Sphera v{APP_VERSION}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-sphera-surface border border-sphera-border text-sphera-green font-medium">
                Connecté
              </span>
            </div>
          </div>

          {/* ── MOBILE HEADER (< md): Grouped Menu vs Category Detail Drill-down ── */}
          <div className="md:hidden shrink-0 border-b border-sphera-border bg-sphera-surface-2">
            <div className="flex items-center justify-between px-4 py-3">
              {mobileView === 'detail' ? (
                <button
                  type="button"
                  onClick={() => setMobileView('menu')}
                  className="flex items-center gap-2 text-sm font-semibold text-white hover:text-sphera-green transition-colors min-w-0"
                >
                  <ArrowLeft className="w-4 h-4 text-sphera-green shrink-0" />
                  <span className="truncate">{TAB_CONFIG[activeTab].title}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-sphera-green" />
                  <span className="text-sm font-semibold text-white">Paramètres</span>
                </div>
              )}

              <div className="flex items-center gap-2 shrink-0">
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin text-sphera-green" />}
                {saveSuccess && <Check className="w-3.5 h-3.5 text-sphera-green" />}
                <Dialog.Close asChild>
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1 text-sphera-text-muted hover:text-white rounded-lg"
                    aria-label="Fermer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </Dialog.Close>
              </div>
            </div>
          </div>

          {/* ── MOBILE STACKED GROUPED CATEGORIES MENU (< md when mobileView === 'menu') ── */}
          {mobileView === 'menu' && (
            <div className="md:hidden flex-1 overflow-y-auto px-4 py-4 space-y-5 bg-sphera-surface custom-scrollbar">
              {/* Compact Profile Summary Banner (Tappable → Profile) */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('profile')
                  setMobileView('detail')
                }}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl bg-sphera-surface-2/80 border border-sphera-border/80 hover:border-sphera-green/45 transition-all text-left"
              >
                {profile?.avatar && !profileImgError ? (
                  <img
                    src={profile.avatar}
                    alt={profile.full_name || 'Avatar'}
                    onError={() => setProfileImgError(true)}
                    className="w-12 h-12 rounded-full object-cover border border-sphera-border shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-sphera-green/25 via-sphera-surface-2 to-sphera-surface border border-sphera-border flex items-center justify-center text-sm font-bold text-white shrink-0">
                    {getProfileInitials()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {profile?.full_name || profile?.username || 'Étudiant'}
                  </p>
                  <p className="text-xs text-sphera-text-muted truncate">
                    @{profile?.username || 'etudiant'}
                  </p>
                </div>
                <CaretRight className="w-4 h-4 text-sphera-text-muted shrink-0" />
              </button>

              {MOBILE_GROUPS.map((group) => (
                <div key={group.title} className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-sphera-text-muted px-1">
                    {group.title}
                  </h3>
                  <div className="rounded-2xl border border-sphera-border/80 bg-sphera-surface-2/55 divide-y divide-sphera-border/60 overflow-hidden">
                    {group.ids.map((id) => {
                      const item = NAV_ITEMS.find((n) => n.id === id)
                      if (!item) return null
                      const Icon = item.icon
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(item.id)
                            setMobileView('detail')
                          }}
                          className="w-full flex items-center gap-3 px-3.5 py-3 hover:bg-sphera-surface-2 active:bg-sphera-surface-2 transition-colors text-left"
                        >
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.accent}`}>
                            <Icon className="w-[18px] h-[18px]" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-white truncate leading-tight">{item.label}</p>
                            <p className="text-[11px] text-sphera-text-muted truncate mt-0.5">{item.desc}</p>
                          </div>
                          <CaretRight className="w-4 h-4 text-sphera-text-muted/80 shrink-0" />
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}

              <div className="pt-2 pb-4 flex items-center justify-between text-[11px] text-sphera-text-muted px-1">
                <span className="font-mono">Sphera v{APP_VERSION}</span>
                <span className="text-sphera-green font-medium">Connecté</span>
              </div>
            </div>
          )}

          {/* ── RIGHT MAIN CONTENT PANE (Always shown on desktop md+; shown on mobile when mobileView === 'detail') ── */}
          <div className={`${mobileView === 'menu' ? 'hidden md:flex' : 'flex'} flex-1 flex-col min-w-0 bg-sphera-surface overflow-hidden`}>
            {/* Desktop Content Header */}
            <div className="hidden md:flex items-center justify-between px-6 py-4 border-b border-sphera-border bg-sphera-surface-2/40 shrink-0">
              <div>
                <h3 className="text-base font-semibold text-white tracking-tight">
                  {TAB_CONFIG[activeTab].title}
                </h3>
                <p className="text-xs text-sphera-text-muted mt-0.5">
                  {TAB_CONFIG[activeTab].desc}
                </p>
              </div>

              <div className="flex items-center gap-3">
                {isRefreshing && !isSaving && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sphera-text-muted/60" />
                )}
                {isSaving && (
                  <span className="flex items-center gap-1.5 text-xs text-sphera-text-muted animate-pulse">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sphera-green" />
                    Sauvegarde...
                  </span>
                )}
                {saveSuccess && (
                  <span className="flex items-center gap-1 text-xs text-sphera-green font-medium">
                    <Check className="w-3.5 h-3.5" /> Enregistré
                  </span>
                )}
                <Dialog.Close asChild>
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1.5 text-sphera-text-muted hover:text-white rounded-lg hover:bg-sphera-surface transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </Dialog.Close>
              </div>
            </div>

            {/* Scrollable Content Body */}
            <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-6 custom-scrollbar">
                <>
                  {/* ── TAB 1: MON PROFIL (Lecture seule) ── */}
                  {activeTab === 'profile' && (() => {
                    const displayYear = formatStudyYear(profile?.study_year)
                    const displayFaculty = formatFaculty(profile?.faculty)
                    const displayUniversity = formatUniversity(profile?.university)

                    return (
                      <div className="space-y-6 animate-in fade-in duration-150">
                        {/* Profile Header Card */}
                        <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2">
                          <div className="flex items-start gap-4">
                            {profile?.avatar && !profileImgError ? (
                              <img
                                src={profile.avatar}
                                alt={profile.full_name || 'Avatar'}
                                onError={() => setProfileImgError(true)}
                                className="w-16 h-16 rounded-full object-cover border-2 border-sphera-border shrink-0 shadow-md"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-sphera-green/25 via-sphera-surface-2 to-sphera-surface border-2 border-sphera-border flex items-center justify-center text-lg font-bold text-white shrink-0">
                                {getProfileInitials()}
                              </div>
                            )}

                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-base font-semibold text-white truncate">
                                  {profile?.full_name || profile?.username || 'Étudiant'}
                                </h3>
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-sphera-green/10 text-sphera-green border border-sphera-green/30 font-medium">
                                  SSO Connecté
                                </span>
                              </div>

                              <p className="text-xs text-sphera-text-muted font-medium truncate">
                                {[displayYear, displayFaculty].filter(Boolean).join(' · ') || 'Profil académique CampusSphere'}
                              </p>

                              {displayUniversity && (
                                <p className="text-xs text-sphera-text-muted/80 truncate">
                                  {displayUniversity}
                                </p>
                              )}

                              <div className="pt-1.5">
                                <a
                                  href={profile?.edit_url || 'https://campussphere.app/settings/profile'}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sphera-green hover:underline group"
                                >
                                  <span>Modifier sur CampusSphere</span>
                                  <ExternalLink className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                                </a>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Detailed Academic Cards (Humanized Values, No Slugs) */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="p-3.5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-1">
                            <span className="text-[10px] uppercase font-semibold text-sphera-text-muted tracking-wider">
                              Niveau d'études
                            </span>
                            <p className="text-xs font-semibold text-white">
                              {displayYear || 'Non renseigné'}
                            </p>
                          </div>

                          <div className="p-3.5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-1">
                            <span className="text-[10px] uppercase font-semibold text-sphera-text-muted tracking-wider">
                              Filière / Spécialité
                            </span>
                            <p className="text-xs font-semibold text-white truncate" title={displayFaculty}>
                              {displayFaculty || 'Non renseignée'}
                            </p>
                          </div>

                          <div className="p-3.5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-1">
                            <span className="text-[10px] uppercase font-semibold text-sphera-text-muted tracking-wider">
                              Établissement
                            </span>
                            <p className="text-xs font-semibold text-white truncate" title={displayUniversity}>
                              {displayUniversity || 'Non renseigné'}
                            </p>
                          </div>
                        </div>

                        {/* Source of Truth Information */}
                        <div className="p-4 rounded-xl border border-sphera-border/60 bg-sphera-surface-2/40 text-xs text-sphera-text-muted space-y-2">
                          <div className="flex items-center gap-2 font-medium text-white">
                            <HelpCircle className="w-4 h-4 text-sphera-green" />
                            <span>Source de vérité du profil</span>
                          </div>
                          <p>
                            Sphera utilise les données de votre profil CampusSphere (photo, nom, filière et université) en lecture seule afin d'adapter automatiquement le niveau de difficulté des synthèses et Q&A sans jamais dupliquer vos informations.
                          </p>
                        </div>
                      </div>
                    )
                  })()}

                {/* ── TAB 2: PRÉFÉRENCES DE GÉNÉRATION ── */}
                {activeTab === 'generation' && (
                  <div className="space-y-6 animate-in fade-in duration-150">
                    {/* Setting 1: Langue par défaut */}
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <Globe className="w-4 h-4 text-sphera-green" />
                            <h4 className="text-sm font-medium text-white">Langue par défaut</h4>
                          </div>
                          <p className="text-xs text-sphera-text-muted mt-0.5">
                            Contrôle la langue dans laquelle l'IA rédige ses réponses et fiches de cours
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {[
                          { value: 'auto', label: 'Automatique (Défaut)' },
                          { value: 'fr', label: 'Français' },
                          { value: 'en', label: 'English' },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleUpdatePreference({ default_language: opt.value as any })}
                            className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-all ${
                              (prefs?.default_language || 'auto') === opt.value
                                ? 'bg-sphera-green/15 text-sphera-green border-sphera-green font-semibold'
                                : 'bg-sphera-surface text-sphera-text-muted border-sphera-border hover:text-white hover:border-sphera-border/80'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {/* Mini explanation */}
                      <div className="flex items-start gap-2 text-[11px] text-sphera-text-muted bg-sphera-surface p-2.5 rounded-lg border border-sphera-border/60">
                        <Info className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                        <div>
                          {prefs?.default_language === 'fr' && (
                            <span><strong>Français forcé :</strong> Toutes les fiches, questions et réponses seront formulées en français, même si le cours source fourni est en anglais.</span>
                          )}
                          {prefs?.default_language === 'en' && (
                            <span><strong>English forced :</strong> All revision sheets, questions and Q&A answers will be generated strictly in English.</span>
                          )}
                          {(!prefs?.default_language || prefs?.default_language === 'auto') && (
                            <span><strong>Détection automatique :</strong> L'IA s'adapte à la langue de votre document ou de votre question. Si votre cours est en anglais, la synthèse sera rédigée en anglais.</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Setting 2: Niveau de détail */}
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-3">
                      <div>
                        <h4 className="text-sm font-medium text-white">Niveau de détail</h4>
                        <p className="text-xs text-sphera-text-muted mt-0.5">
                          Longueur et profondeur des explications pédagogiques
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {[
                          { value: 'court', label: 'Court (Concis)' },
                          { value: 'standard', label: 'Standard (Défaut)' },
                          { value: 'detaille', label: 'Approfondi (Détaillé)' },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleUpdatePreference({ detail_level: opt.value as any })}
                            className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-all ${
                              (prefs?.detail_level || 'standard') === opt.value
                                ? 'bg-sphera-green/15 text-sphera-green border-sphera-green font-semibold'
                                : 'bg-sphera-surface text-sphera-text-muted border-sphera-border hover:text-white hover:border-sphera-border/80'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {/* Mini explanation */}
                      <div className="flex items-start gap-2 text-[11px] text-sphera-text-muted bg-sphera-surface p-2.5 rounded-lg border border-sphera-border/60">
                        <Info className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                        <div>
                          {prefs?.detail_level === 'court' && (
                            <span><strong>Concis :</strong> Va droit au but avec des listes à puces condensées. Idéal pour des révisions express de dernière minute avant un examen.</span>
                          )}
                          {prefs?.detail_level === 'detaille' && (
                            <span><strong>Détaillé :</strong> L'IA approfondit chaque notion, ajoute des démonstrations et des exemples concrets pour une compréhension exhaustive.</span>
                          )}
                          {(!prefs?.detail_level || prefs?.detail_level === 'standard') && (
                            <span><strong>Standard :</strong> Équilibre parfait entre clarté synthétique et explications indispensables pour vos cours universitaires.</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Setting 3: Tonalité */}
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-3">
                      <div>
                        <h4 className="text-sm font-medium text-white">Tonalité du tuteur IA</h4>
                        <p className="text-xs text-sphera-text-muted mt-0.5">
                          Le style de communication employé par Sphera dans le chat et les retours
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {[
                          { value: 'decontracte', label: 'Pédagogique & Complice (Défaut)' },
                          { value: 'formel', label: 'Académique & Formel' },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleUpdatePreference({ tone: opt.value as any })}
                            className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-all ${
                              (prefs?.tone || 'decontracte') === opt.value
                                ? 'bg-sphera-green/15 text-sphera-green border-sphera-green font-semibold'
                                : 'bg-sphera-surface text-sphera-text-muted border-sphera-border hover:text-white hover:border-sphera-border/80'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {/* Mini explanation */}
                      <div className="flex items-start gap-2 text-[11px] text-sphera-text-muted bg-sphera-surface p-2.5 rounded-lg border border-sphera-border/60">
                        <Info className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                        <div>
                          {prefs?.tone === 'formel' ? (
                            <span><strong>Académique :</strong> Formulations soutenues, vocabulaire rigoureux et posture académique digne d'un professeur d'amphithéâtre.</span>
                          ) : (
                            <span><strong>Bienveillant :</strong> Ton chaleureux, encourageant et dynamique, idéal pour dédramatiser les révisions complexes.</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Setting 4: Mémoire d'apprentissage adaptative */}
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Brain weight="duotone" className="w-4 h-4 text-sphera-green shrink-0" />
                            <h4 className="text-sm font-medium text-white">Mémoire d&apos;apprentissage adaptative</h4>
                          </div>
                          <p className="text-xs text-sphera-text-muted mt-0.5">
                            Permet au Chat Sphera de s&apos;adapter automatiquement à tes prochains examens, tes cours fragiles et tes consignes personnelles.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={memory?.enabled ?? true}
                          onClick={() => handleUpdateMemory({ enabled: !(memory?.enabled ?? true) })}
                          disabled={!memory || isSaving}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                            memory?.enabled !== false ? 'bg-sphera-green' : 'bg-sphera-border'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-black transition-transform ${
                              memory?.enabled !== false ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      {memory && (
                        <div className={`space-y-3.5 ${!memory.enabled ? 'opacity-50' : ''}`}>
                          {/* Auto-synced workspace signals */}
                          {(memory.upcomingExams.length > 0 || memory.weakCourses.length > 0 || memory.todayTasks.length > 0) && (
                            <div className="p-3 rounded-lg bg-sphera-surface border border-sphera-border/70 space-y-2.5">
                              <p className="text-[11px] font-semibold text-white/80">
                                Synchronisé automatiquement depuis ton espace
                              </p>

                              {memory.upcomingExams.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <CalendarBlank className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                  {memory.upcomingExams.map((exam) => (
                                    <span
                                      key={exam.id}
                                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-sphera-surface-2 border border-sphera-border text-[11px] text-white/90"
                                    >
                                      <span
                                        className="w-2 h-2 rounded-full shrink-0"
                                        style={{ backgroundColor: exam.color || '#22c55e' }}
                                      />
                                      <span>{exam.name}</span>
                                      <span className="text-[10px] font-semibold text-cyan-300">
                                        {exam.daysUntil === 0 ? 'Auj.' : `J-${exam.daysUntil}`}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              )}

                              {memory.weakCourses.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <WarningCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  {memory.weakCourses.map((c) => (
                                    <span
                                      key={c.sessionId}
                                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-sphera-surface-2 border border-sphera-border text-[11px] text-white/90"
                                    >
                                      <span className="truncate max-w-[180px]">{c.title}</span>
                                      <span className="text-[10px] font-semibold text-amber-300">{c.score}%</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Custom persistent instructions / memory notes */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-white/90">
                                Consignes mémorisées ({memory.learningNotes.length}/10)
                              </span>
                              {memory.learningNotes.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateMemory({ learningNotes: [] })}
                                  disabled={isSaving}
                                  className="inline-flex items-center gap-1 text-[11px] text-sphera-text-muted hover:text-red-400 transition-colors cursor-pointer"
                                >
                                  <Trash className="w-3 h-3" />
                                  <span>Tout effacer</span>
                                </button>
                              )}
                            </div>

                            {memory.learningNotes.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {memory.learningNotes.map((note, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sphera-surface border border-sphera-border text-xs text-white/90"
                                  >
                                    <span>{note}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateMemory({
                                          learningNotes: memory.learningNotes.filter((_, i) => i !== idx),
                                        })
                                      }
                                      className="text-sphera-text-muted hover:text-red-400 transition-colors cursor-pointer"
                                      title="Supprimer cette consigne"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}

                            <form onSubmit={handleAddMemoryNote} className="flex items-center gap-2 pt-0.5">
                              <input
                                type="text"
                                value={newMemoryNote}
                                onChange={(e) => setNewMemoryNote(e.target.value)}
                                maxLength={140}
                                placeholder="Ex : Utilise toujours des analogies visuelles, ne saute aucune étape en maths..."
                                className="flex-1 px-3 py-2 rounded-lg bg-sphera-surface border border-sphera-border text-xs text-white placeholder-sphera-text-muted focus:outline-none focus:border-sphera-green"
                              />
                              <button
                                type="submit"
                                disabled={!newMemoryNote.trim() || isSaving || memory.learningNotes.length >= 10}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-sphera-green text-black text-xs font-semibold hover:bg-green-400 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Ajouter</span>
                              </button>
                            </form>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Setting: Proactive Companion Auto-Preparation (Opt-in Mode 2) */}
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-sphera-green/10 border border-sphera-green/30 flex items-center justify-center text-sphera-green shrink-0 mt-0.5">
                            <Sparkles weight="duotone" className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-sm font-medium text-white flex items-center gap-2">
                              <span>Préparation proactive Sphera</span>
                              <span className="px-1.5 py-0.5 rounded bg-sphera-green/15 text-sphera-green text-[10px] font-semibold">
                                Optionnel
                              </span>
                            </h4>
                            <p className="text-xs text-sphera-text-muted mt-0.5 leading-relaxed">
                              Quand tu as des flashcards ou un quiz planifié dans les prochaines 24h,
                              Sphera peut les pré-générer en avance pour démarrer sans attente
                              (uniquement si tu es actif &lt; 48h et qu&apos;il te reste au moins 2 crédits).
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(prefs?.proactive_prep_enabled)}
                          disabled={isSaving || !prefs}
                          onClick={() =>
                            handleUpdatePreference({
                              proactive_prep_enabled: !prefs?.proactive_prep_enabled,
                            })
                          }
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                            prefs?.proactive_prep_enabled
                              ? 'bg-sphera-green'
                              : 'bg-sphera-surface border border-sphera-border'
                          }`}
                          title={
                            prefs?.proactive_prep_enabled
                              ? 'Désactiver la préparation proactive'
                              : 'Activer la préparation proactive'
                          }
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              prefs?.proactive_prep_enabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      {prefs?.proactive_prep_enabled && (
                        <div className="pt-2 border-t border-sphera-border/60 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-medium text-white/90">
                                Plafond hebdomadaire d&apos;auto-préparation
                              </span>
                              <p className="text-[11px] text-sphera-text-muted">
                                Utilisées cette semaine :{' '}
                                <strong className="text-white">
                                  {briefingInfo?.proactiveSettings.usedThisWeek ?? 0} /{' '}
                                  {prefs.proactive_prep_weekly_cap ?? 2}
                                </strong>
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {[1, 2, 3].map((cap) => (
                                <button
                                  key={cap}
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() =>
                                    handleUpdatePreference({ proactive_prep_weekly_cap: cap })
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                    (prefs.proactive_prep_weekly_cap ?? 2) === cap
                                      ? 'bg-sphera-green/15 border-sphera-green/50 text-sphera-green'
                                      : 'bg-sphera-surface border-sphera-border text-sphera-text-muted hover:text-white'
                                  }`}
                                >
                                  {cap} / sem
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {briefingInfo && briefingInfo.recentInitiatives.length > 0 && (
                        <div className="pt-2 border-t border-sphera-border/60 space-y-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-sphera-text-muted">
                            Initiatives récentes de Sphera
                          </span>
                          <div className="space-y-1.5">
                            {briefingInfo.recentInitiatives.slice(0, 4).map((init) => (
                              <div
                                key={init.id}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-sphera-surface border border-sphera-border/70 text-[11px]"
                              >
                                <span className="text-white/90 truncate">{init.title}</span>
                                <span
                                  className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    init.status === 'ready'
                                      ? 'bg-sphera-green/15 text-sphera-green'
                                      : init.status === 'accepted'
                                        ? 'bg-sky-500/15 text-sky-300'
                                        : 'bg-sphera-surface-2 text-sphera-text-muted'
                                  }`}
                                >
                                  {init.status === 'ready'
                                    ? 'Prêt'
                                    : init.status === 'accepted'
                                      ? 'Acceptée'
                                      : 'Reportée'}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ── TAB 3: PARAMÈTRES PAR OUTIL (Quiz & Flashcards) ── */}
                {activeTab === 'tools' && (
                  <div className="space-y-6 animate-in fade-in duration-150">
                    {/* Setting Quiz Questions Count */}
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-medium text-white">Nombre de questions (Quiz)</h4>
                          <span className="text-xs font-semibold text-sphera-green">
                            {prefs?.quiz_question_count ? `${prefs.quiz_question_count} questions` : 'Auto (recommandé)'}
                          </span>
                        </div>
                        <p className="text-xs text-sphera-text-muted mt-0.5">
                          Quantité de questions à choix multiples produites pour chaque cours
                        </p>
                      </div>

                      {/* Presets Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdatePreference({ quiz_question_count: null })}
                          className={`py-2 px-2 rounded-lg text-xs font-medium border text-center transition-all ${
                            prefs?.quiz_question_count === null || prefs?.quiz_question_count === undefined
                              ? 'bg-sphera-green/15 text-sphera-green border-sphera-green font-semibold'
                              : 'bg-sphera-surface text-sphera-text-muted border-sphera-border hover:text-white'
                          }`}
                        >
                          Auto
                        </button>
                        {[5, 10, 15, 20, 30].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => handleUpdatePreference({ quiz_question_count: num })}
                            className={`py-2 px-2 rounded-lg text-xs font-medium border text-center transition-all ${
                              prefs?.quiz_question_count === num
                                ? 'bg-sphera-green/15 text-sphera-green border-sphera-green font-semibold'
                                : 'bg-sphera-surface text-sphera-text-muted border-sphera-border hover:text-white'
                            }`}
                          >
                            {num} questions
                          </button>
                        ))}
                      </div>

                      {/* Mini explanation */}
                      <div className="flex items-start gap-2 text-[11px] text-sphera-text-muted bg-sphera-surface p-2.5 rounded-lg border border-sphera-border/60">
                        <Info className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                        <div>
                          {prefs?.quiz_question_count ? (
                            <span><strong>Volume fixe :</strong> Sphera générera exactement {prefs.quiz_question_count} questions pour vos quiz. Note : un nombre élevé peut allonger légèrement le temps de réponse initial.</span>
                          ) : (
                            <span><strong>Mode automatique :</strong> Sphera évalue la densité du cours et génère automatiquement le nombre idéal (entre 20 et 30 questions) pour tester exhaustivement chaque chapitre.</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Setting Quiz Time Limit */}
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-medium text-white">Temps par question (Quiz)</h4>
                          <span className="text-xs font-semibold text-sphera-green">
                            {prefs?.quiz_time_limit || 15} secondes
                          </span>
                        </div>
                        <p className="text-xs text-sphera-text-muted mt-0.5">
                          Temps de réflexion par défaut pour les sessions d'entraînement chronométrées
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[10, 15, 20, 30].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => handleUpdatePreference({ quiz_time_limit: sec })}
                            className={`py-2 px-2 rounded-lg text-xs font-medium border text-center transition-all flex items-center justify-center gap-1.5 ${
                              (prefs?.quiz_time_limit || 15) === sec
                                ? 'bg-sphera-green/15 text-sphera-green border-sphera-green font-semibold'
                                : 'bg-sphera-surface text-sphera-text-muted border-sphera-border hover:text-white'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            {sec} secondes
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Setting Flashcards Count */}
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-medium text-white">Nombre de Cartes mémoire</h4>
                          <span className="text-xs font-semibold text-sphera-green">
                            {prefs?.flashcard_count ? `${prefs.flashcard_count} cartes` : 'Auto (recommandé)'}
                          </span>
                        </div>
                        <p className="text-xs text-sphera-text-muted mt-0.5">
                          Nombre de flashcards recto/verso créées par paquet de révision
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdatePreference({ flashcard_count: null })}
                          className={`py-2 px-2 rounded-lg text-xs font-medium border text-center transition-all ${
                            prefs?.flashcard_count === null || prefs?.flashcard_count === undefined
                              ? 'bg-sphera-green/15 text-sphera-green border-sphera-green font-semibold'
                              : 'bg-sphera-surface text-sphera-text-muted border-sphera-border hover:text-white'
                          }`}
                        >
                          Auto
                        </button>
                        {[5, 10, 15, 20, 30].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => handleUpdatePreference({ flashcard_count: num })}
                            className={`py-2 px-2 rounded-lg text-xs font-medium border text-center transition-all ${
                              prefs?.flashcard_count === num
                                ? 'bg-sphera-green/15 text-sphera-green border-sphera-green font-semibold'
                                : 'bg-sphera-surface text-sphera-text-muted border-sphera-border hover:text-white'
                            }`}
                          >
                            {num} cartes
                          </button>
                        ))}
                      </div>

                      {/* Mini explanation */}
                      <div className="flex items-start gap-2 text-[11px] text-sphera-text-muted bg-sphera-surface p-2.5 rounded-lg border border-sphera-border/60">
                        <Info className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                        <div>
                          {prefs?.flashcard_count ? (
                            <span><strong>Paquet ciblé :</strong> Sphera créera précisément {prefs.flashcard_count} fiches de mémorisation active couvrant les termes clés essentiels.</span>
                          ) : (
                            <span><strong>Mode automatique :</strong> L'IA ajuste le nombre de cartes (jusqu'à 30) pour couvrir toutes les définitions, théorèmes et formules du cours.</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 4: USAGE & QUOTA (Vue détaillée) ── */}
                {activeTab === 'quota' && (
                  <div className="space-y-6 animate-in fade-in duration-150">
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-white">Consommation hebdomadaire</h4>
                        <div className="flex items-center gap-2">
                          {(quota?.bonus ?? 0) > 0 && (
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sphera-green/15 text-sphera-green border border-sphera-green/35">
                              +{quota?.bonus} bonus
                            </span>
                          )}
                          <span className="text-sm font-bold text-sphera-green">
                            {Number(quota?.used ?? 0).toFixed((quota?.used ?? 0) % 1 === 0 ? 0 : 1)} / {quota?.limit ?? 10} générations
                          </span>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full h-3 rounded-full bg-sphera-surface overflow-hidden border border-sphera-border">
                        <div
                          className="h-full bg-sphera-green rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, (((quota?.used ?? 0) / (quota?.limit ?? 10)) * 100))}%`,
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-sphera-text-muted pt-1">
                        <span>
                          {Math.max(0, (quota?.limit ?? 10) - (quota?.used ?? 0)).toFixed((((quota?.limit ?? 10) - (quota?.used ?? 0)) % 1 === 0) ? 0 : 1)} génération(s) restante(s)
                        </span>
                        <span>
                          {quota?.resetsOn
                            ? `Renouvellement le ${new Date(quota.resetsOn).toLocaleDateString('fr-FR', {
                                weekday: 'long',
                                day: 'numeric',
                                month: 'long',
                              })}`
                            : 'Renouvellement chaque lundi matin'}
                        </span>
                      </div>
                    </div>

                    {/* Parrainage & Générations Bonus */}
                    <ReferralCard />

                    {/* Quota Rules Card */}
                    <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface space-y-3">
                      <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
                        Règles de décompte du quota
                      </h4>
                      <ul className="text-xs text-sphera-text-muted space-y-2.5">
                        <li className="flex items-start gap-2">
                          <span className="text-sphera-green font-bold">•</span>
                          <span><strong>1 unité :</strong> Création d'une session complète sur l'ensemble d'un cours (fiche, quiz, flashcards, podcast deep dive).</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-cyan-400 font-bold">•</span>
                          <span><strong>0,5 unité :</strong> Génération ciblée par chapitre (Quiz ou Cartes mémoire par bloc), régénération de fiche ou outil sur texte sélectionné.</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-emerald-400 font-bold">•</span>
                          <span><strong>100% Gratuit (0 quota) :</strong> Assistant Chat Q&A en direct, création de notes personnelles, consultation des fiches et entraînements quiz.</span>
                        </li>
                      </ul>
                    </div>
                  </div>
                )}

                {/* ── TAB 5: ACTIVITÉ & STREAK (Style GitHub) ── */}
                {activeTab === 'stats' && (
                  <div className="animate-in fade-in duration-150">
                    <ActivityStreakGrid stats={stats} />
                  </div>
                )}

                {/* ── TAB: NOTIFICATIONS & RAPPELS ── */}
                {activeTab === 'notifications' && (
                  <div className="space-y-5 animate-in fade-in duration-200">
                    {/* Device Push Card */}
                    <div className="p-4 sm:p-5 rounded-xl bg-sphera-surface-2 border border-sphera-border space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
                            <Bell className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-semibold text-white">
                              {t('notifications.deviceCardTitle')}
                            </h3>
                            <p className="text-xs text-sphera-text-muted mt-0.5">
                              {pushState === 'subscribed'
                                ? t('notifications.statusSubscribed')
                                : pushState === 'denied'
                                  ? t('notifications.statusDenied')
                                  : pushState === 'ios-needs-install'
                                    ? t('notifications.statusIosInstall')
                                    : pushState === 'unsupported'
                                      ? t('notifications.statusUnsupported')
                                      : pushState === 'server-unconfigured'
                                        ? t('notifications.statusUnconfigured')
                                        : t('notifications.statusPrompt')}
                            </p>
                          </div>
                        </div>

                        {pushState === 'subscribed' ? (
                          <button
                            type="button"
                            onClick={() => void disablePush()}
                            disabled={pushBusy}
                            className="h-9 px-3.5 rounded-lg border border-sphera-border bg-sphera-surface text-xs font-medium text-sphera-text-muted hover:text-white transition disabled:opacity-60 cursor-pointer shrink-0"
                          >
                            {t('notifications.disableButton')}
                          </button>
                        ) : pushState === 'prompt' ? (
                          <button
                            type="button"
                            onClick={() => void enablePush()}
                            disabled={pushBusy}
                            className="h-9 px-3.5 rounded-lg bg-sphera-green text-black text-xs font-semibold hover:brightness-110 transition disabled:opacity-60 cursor-pointer shrink-0"
                          >
                            {t('notifications.enableButton')}
                          </button>
                        ) : pushState === 'ios-needs-install' ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClose()
                              openInstallAppGuide()
                            }}
                            className="h-9 px-3.5 rounded-lg bg-sphera-green text-black text-xs font-semibold hover:brightness-110 transition cursor-pointer shrink-0"
                          >
                            {t('notifications.installIosButton')}
                          </button>
                        ) : null}
                      </div>

                      <div className="flex items-start gap-2 text-[11px] text-sphera-text-muted bg-sphera-surface p-3 rounded-lg border border-sphera-border/60">
                        <Info className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                        <span>{t('notifications.emailCascadeNote')}</span>
                      </div>
                    </div>

                    {/* Alert Category Toggles */}
                    <div className="p-4 sm:p-5 rounded-xl bg-sphera-surface-2 border border-sphera-border space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-sphera-text-muted">
                        {t('notifications.categoriesTitle')}
                      </h3>

                      {(
                        [
                          {
                            key: 'sphera_study_reminders',
                            title: t('notifications.studyRemindersTitle'),
                            desc: t('notifications.studyRemindersDesc'),
                          },
                          {
                            key: 'sphera_generation_ready',
                            title: t('notifications.generationReadyTitle'),
                            desc: t('notifications.generationReadyDesc'),
                          },
                          {
                            key: 'sphera_weekly_quota',
                            title: t('notifications.weeklyQuotaTitle'),
                            desc: t('notifications.weeklyQuotaDesc'),
                          },
                          {
                            key: 'system_updates',
                            title: t('notifications.emailFallbackTitle'),
                            desc: t('notifications.emailFallbackDesc'),
                          },
                        ] as const
                      ).map((item) => {
                        const checked = notifPrefs[item.key]
                        return (
                          <button
                            key={item.key}
                            type="button"
                            role="switch"
                            aria-checked={checked}
                            onClick={() => void toggleNotifPref(item.key)}
                            className="w-full flex items-center justify-between gap-4 p-3 rounded-xl bg-sphera-surface border border-sphera-border/70 hover:border-sphera-green/40 transition text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white leading-tight">{item.title}</p>
                              <p className="text-xs text-sphera-text-muted mt-0.5">{item.desc}</p>
                            </div>
                            <span
                              className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                                checked ? 'bg-sphera-green justify-end' : 'bg-zinc-700 justify-start'
                              }`}
                            >
                              <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* ── TAB 6: APPARENCE & THÈME ── */}
                {activeTab === 'appearance' && (() => {
                  const activeTheme = (prefs?.theme === 'clair' || (!prefs?.theme && getSavedTheme() === 'clair')) ? 'clair' : 'sombre'

                  return (
                    <div className="space-y-6 animate-in fade-in duration-150">
                      {/* Setting 0: Langue de l'interface */}
                      <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <Globe className="w-4 h-4 text-sphera-green" />
                              <h4 className="text-sm font-medium text-white">{t('appearance.interfaceLanguageTitle')}</h4>
                            </div>
                            <p className="text-xs text-sphera-text-muted mt-0.5">
                              {t('appearance.interfaceLanguageDesc')}
                            </p>
                          </div>
                          <LanguageSwitcher variant="dropdown" />
                        </div>
                      </div>

                      <div className="p-5 rounded-xl border border-sphera-border bg-sphera-surface-2 space-y-4">
                        <div>
                          <h4 className="text-sm font-medium text-white">{t('appearance.themeTitle')}</h4>
                          <p className="text-xs text-sphera-text-muted mt-0.5">
                            {t('appearance.themeDesc')}
                          </p>
                        </div>

                        {/* 2 Interactive Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {/* Option 1: Mode Sombre Studio */}
                          <button
                            type="button"
                            onClick={() => handleUpdatePreference({ theme: 'sombre' })}
                            className={`p-4 rounded-xl border text-left transition-all relative flex flex-col justify-between gap-3 group ${
                              activeTheme === 'sombre'
                                ? 'bg-sphera-green/10 border-sphera-green shadow-sm ring-1 ring-sphera-green/30'
                                : 'bg-sphera-surface border-sphera-border hover:border-sphera-border/80 hover:bg-sphera-surface/80'
                            }`}
                          >
                            <div className="space-y-2">
                              {/* Mini Preview Mock */}
                              <div className="w-full h-20 rounded-lg p-2.5 bg-[#0D0E10] border border-[#222222] flex flex-col justify-between select-none pointer-events-none">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" />
                                    <div className="w-12 h-1.5 rounded bg-[#222222]" />
                                  </div>
                                  <div className="w-6 h-1.5 rounded bg-[#1F1F1F]" />
                                </div>
                                <div className="p-2 rounded bg-[#111111] border border-[#222222] flex items-center justify-between">
                                  <div className="space-y-1">
                                    <div className="w-16 h-1.5 rounded bg-[#F5F5F5]/90" />
                                    <div className="w-10 h-1 rounded bg-[#888888]/60" />
                                  </div>
                                  <div className="w-3.5 h-3.5 rounded bg-[#22C55E]/20 flex items-center justify-center text-[8px] text-[#22C55E]">✓</div>
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-white">{t('appearance.darkTheme')}</span>
                                  {activeTheme === 'sombre' && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-sphera-green/20 text-sphera-green font-medium">
                                      {t('appearance.activeBadge')}
                                    </span>
                                  )}
                                </div>
                                {activeTheme === 'sombre' && <Check className="w-4 h-4 text-sphera-green shrink-0" />}
                              </div>

                              <p className="text-xs text-sphera-text-muted">
                                {t('appearance.darkThemeDesc')}
                              </p>
                            </div>

                            {/* Color chips */}
                            <div className="flex items-center gap-1.5 pt-1 border-t border-sphera-border/60">
                              <span className="text-[10px] text-sphera-text-muted mr-1">Palette :</span>
                              <div className="w-3.5 h-3.5 rounded-full bg-[#0D0E10] border border-[#333]" title="Fond #0D0E10" />
                              <div className="w-3.5 h-3.5 rounded-full bg-[#111111] border border-[#333]" title="Surface #111111" />
                              <div className="w-3.5 h-3.5 rounded-full bg-[#222222] border border-[#444]" title="Bordure #222222" />
                              <div className="w-3.5 h-3.5 rounded-full bg-[#22C55E]" title="Primaire #22C55E" />
                            </div>
                          </button>

                          {/* Option 2: Mode Clair Nature */}
                          <button
                            type="button"
                            onClick={() => handleUpdatePreference({ theme: 'clair' })}
                            className={`p-4 rounded-xl border text-left transition-all relative flex flex-col justify-between gap-3 group ${
                              activeTheme === 'clair'
                                ? 'bg-sphera-green/10 border-sphera-green shadow-sm ring-1 ring-sphera-green/30'
                                : 'bg-sphera-surface border-sphera-border hover:border-sphera-border/80 hover:bg-sphera-surface/80'
                            }`}
                          >
                            <div className="space-y-2">
                              {/* Mini Preview Mock */}
                              <div className="w-full h-20 rounded-lg p-2.5 bg-[#F4FBF7] border border-[#DCEDE2] flex flex-col justify-between select-none pointer-events-none">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" />
                                    <div className="w-12 h-1.5 rounded bg-[#DCEDE2]" />
                                  </div>
                                  <div className="w-6 h-1.5 rounded bg-[#EAF5EE]" />
                                </div>
                                <div className="p-2 rounded bg-[#FFFFFF] border border-[#DCEDE2] shadow-sm flex items-center justify-between">
                                  <div className="space-y-1">
                                    <div className="w-16 h-1.5 rounded bg-[#17301F]" />
                                    <div className="w-10 h-1 rounded bg-[#66806F]" />
                                  </div>
                                  <div className="w-3.5 h-3.5 rounded bg-[#22C55E]/20 flex items-center justify-center text-[8px] text-[#22C55E]">✓</div>
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-white">{t('appearance.lightTheme')}</span>
                                  {activeTheme === 'clair' && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-sphera-green/20 text-sphera-green font-medium">
                                      {t('appearance.activeBadge')}
                                    </span>
                                  )}
                                </div>
                                {activeTheme === 'clair' && <Check className="w-4 h-4 text-sphera-green shrink-0" />}
                              </div>

                              <p className="text-xs text-sphera-text-muted">
                                {t('appearance.lightThemeDesc')}
                              </p>
                            </div>

                            {/* Color chips */}
                            <div className="flex items-center gap-1.5 pt-1 border-t border-sphera-border/60">
                              <span className="text-[10px] text-sphera-text-muted mr-1">Palette :</span>
                              <div className="w-3.5 h-3.5 rounded-full bg-[#F4FBF7] border border-[#DCEDE2]" title="Fond #F4FBF7" />
                              <div className="w-3.5 h-3.5 rounded-full bg-[#FFFFFF] border border-[#DCEDE2]" title="Surface #FFFFFF" />
                              <div className="w-3.5 h-3.5 rounded-full bg-[#DCEDE2] border border-[#BBDBC6]" title="Bordure #DCEDE2" />
                              <div className="w-3.5 h-3.5 rounded-full bg-[#17301F]" title="Texte #17301F" />
                              <div className="w-3.5 h-3.5 rounded-full bg-[#22C55E]" title="Primaire #22C55E" />
                            </div>
                          </button>
                        </div>

                        {/* Mini explanation */}
                        <div className="flex items-start gap-2 text-[11px] text-sphera-text-muted bg-sphera-surface p-3 rounded-lg border border-sphera-border/60">
                          <Info className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                          <div>
                            {activeTheme === 'clair' ? (
                              <span>
                                <strong>Mode Clair Nature actif :</strong> Conçu avec un fond sauge reposant (<code className="text-[10px] px-1 py-0.5 rounded bg-sphera-surface-2 border border-sphera-border/60">#F4FBF7</code>), des cartes blanches pures (<code className="text-[10px] px-1 py-0.5 rounded bg-sphera-surface-2 border border-sphera-border/60">#FFFFFF</code>), des bordures pastel (<code className="text-[10px] px-1 py-0.5 rounded bg-sphera-surface-2 border border-sphera-border/60">#DCEDE2</code>) et une typographie forêt sombre (<code className="text-[10px] px-1 py-0.5 rounded bg-sphera-surface-2 border border-sphera-border/60">#17301F</code>) pour éliminer toute fatigue oculaire en plein jour.
                              </span>
                            ) : (
                              <span>
                                <strong>Mode Sombre Studio actif :</strong> Idéal pour les révisions nocturnes et les environnements peu éclairés. Fond noir carbone (<code className="text-[10px] px-1 py-0.5 rounded bg-sphera-surface-2 border border-sphera-border/60">#0D0E10</code>) avec contraste optimisé sur les accents émeraude (<code className="text-[10px] px-1 py-0.5 rounded bg-sphera-surface-2 border border-sphera-border/60">#22C55E</code>).
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })()}
              </>
          </div>
        </div>
      </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
