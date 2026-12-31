import React, { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Plus, SignOut as LogOut, FileText, ArrowSquareOut as ExternalLink, Lightning as Zap, NotePencil as FilePenLine, CaretLeft as ChevronLeft, CaretRight as ChevronRight, MagnifyingGlass as Search, X, List as Menu, Sliders, Question as HelpCircle, DotsThreeVertical as MoreVertical, BookOpen, Exam, ChatCircle, CalendarCheck, DownloadSimple, Gift } from "@phosphor-icons/react";
import { useTranslation } from 'react-i18next'
import { HelpCenterModal } from '@cs/ui'
import { openExternalUrl } from '@cs/mobile'
import { useSpheraAuth } from '../../contexts/SpheraAuthContext'
import { usePwaInstall, openInstallAppGuide } from '../../hooks/usePwaInstall'
import {
  getMyQuizSessions,
  getSessions,
  getAnnales,
  createSsoCode,
  submitSpheraFeedback,
  getMySpheraReview,
  submitSpheraReview,
} from '../../services/spheraApi'
import { QuotaIndicator } from '../app/QuotaIndicator'
import { SearchModal } from '../app/SearchModal'
import { SpheraSettingsModal } from '../settings/SpheraSettingsModal'
import { useSessionsQuery, useAnnalesQuery, useQuizSessionsQuery, useChatThreadsQuery, invalidateSpheraSessions } from '../../hooks/useSpheraQueries'
import { encodeHashId } from '../../lib/hashids'
import { APP_VERSION_WITH_BUILD } from '../../lib/appVersion'

interface AvatarUserLike {
  avatar?: string | null
  first_name?: string | null
  last_name?: string | null
  username?: string | null
  email?: string | null
}

function getUserInitials(user?: AvatarUserLike | null): string {
  const first = (user?.first_name || '').trim()
  const last = (user?.last_name || '').trim()
  if (first && last) return `${first[0]}${last[0]}`.toUpperCase()
  if (first) return first.slice(0, 2).toUpperCase()
  const username = (user?.username || '').trim()
  if (username) {
    const parts = username.split(/[\s._-]+/).filter(Boolean)
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    return username.slice(0, 2).toUpperCase()
  }
  const email = (user?.email || '').trim()
  if (email) return email.slice(0, 2).toUpperCase()
  return 'US'
}

const UserAvatar: React.FC<{
  user?: AvatarUserLike | null
  className?: string
  fallbackClassName?: string
}> = ({ user, className = 'w-8 h-8', fallbackClassName = 'text-xs' }) => {
  const [imgError, setImgError] = useState(false)
  const src = user?.avatar?.trim() || ''

  useEffect(() => {
    setImgError(false)
  }, [src])

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt="Avatar"
        onError={() => setImgError(true)}
        className={`${className} rounded-full object-cover shrink-0`}
      />
    )
  }

  return (
    <div
      className={`${className} ${fallbackClassName} rounded-full bg-gradient-to-br from-sphera-green/25 via-sphera-surface-2 to-sphera-surface flex items-center justify-center font-bold tracking-tight text-white shrink-0 select-none`}
    >
      {getUserInitials(user)}
    </div>
  )
}

interface UserProfileMenuProps {
  isOpen: boolean
  onClose: () => void
  onOpenSettings: () => void
  onOpenInvite: () => void
  onOpenHelp: () => void
  user: any
  logout: () => void
  className?: string
}

const UserProfileMenu: React.FC<UserProfileMenuProps> = ({
  isOpen,
  onClose,
  onOpenSettings,
  onOpenInvite,
  onOpenHelp,
  user,
  logout,
  className = '',
}) => {
  const { t } = useTranslation('navigation')
  const { isInstalled, canPromptNative, os } = usePwaInstall()
  const showInstallItem = !isInstalled && (canPromptNative || os === 'ios')
  if (!isOpen) return null

  return (
    <>
      {/* Invisible backdrop to dismiss on click outside */}
      <div className="fixed inset-0 z-40" onClick={onClose} />

      <div
        className={`z-50 bg-sphera-surface border border-sphera-border rounded-2xl shadow-2xl p-3.5 space-y-2.5 animate-in fade-in slide-in-from-bottom-2 duration-150 ${className}`}
        role="dialog"
        aria-label={t('sidebar.userMenuAria')}
      >
        {/* User identity & Close */}
        <div className="flex items-center justify-between pb-2 border-b border-sphera-border">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar
              user={user}
              className="w-8 h-8 border border-sphera-border shadow-sm"
              fallbackClassName="text-xs"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {user?.first_name || user?.last_name
                  ? `${user.first_name || ''} ${user.last_name || ''}`.trim()
                  : user?.username}
              </p>
              <p className="text-[10px] text-sphera-text-muted truncate">
                @{user?.username || 'etudiant'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2 transition-colors"
            title={t('sidebar.close')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Actions list */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenSettings()
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-white hover:bg-sphera-surface-2 hover:text-sphera-green transition-colors text-left group"
          >
            <div className="w-6 h-6 rounded-lg bg-sphera-green/10 text-sphera-green flex items-center justify-center shrink-0">
              <Sliders className="w-3.5 h-3.5" />
            </div>
            <div className="flex-1 truncate">
              <div className="font-semibold">{t('sidebar.settingsTitle')}</div>
              <div className="text-[10px] text-sphera-text-muted truncate">{t('sidebar.settingsDesc')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenInvite()
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-white hover:bg-sphera-surface-2 hover:text-sphera-green transition-colors text-left group cursor-pointer"
          >
            <div className="w-6 h-6 rounded-lg bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
              <Gift className="w-3.5 h-3.5" weight="duotone" />
            </div>
            <div className="flex-1 truncate">
              <div className="font-semibold flex items-center gap-1.5">
                <span>Inviter un ami</span>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-sphera-green/15 text-sphera-green border border-sphera-green/30">
                  +3
                </span>
              </div>
              <div className="text-[10px] text-sphera-text-muted truncate">Gagnez 3 générations bonus chacun</div>
            </div>
          </button>

          <button
            type="button"
            onClick={async () => {
              onClose()
              const code = await createSsoCode()
              const target = code
                ? `https://campussphere.app/?sso_code=${encodeURIComponent(code)}`
                : 'https://campussphere.app'
              await openExternalUrl(target, { preferAppLinkHandoff: true })
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-white hover:bg-sphera-surface-2 transition-colors text-left group cursor-pointer"
          >
            <div className="w-6 h-6 rounded-lg bg-orange-500/10 text-orange-400 flex items-center justify-center shrink-0">
              <ExternalLink className="w-3.5 h-3.5" />
            </div>
            <div className="flex-1 truncate">
              <div className="font-semibold">{t('sidebar.campusSphereTitle')}</div>
              <div className="text-[10px] text-sphera-text-muted truncate">{t('sidebar.campusSphereDesc')}</div>
            </div>
          </button>

          {showInstallItem && (
            <button
              type="button"
              onClick={() => {
                onClose()
                openInstallAppGuide()
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-white hover:bg-sphera-surface-2 hover:text-sphera-green transition-colors text-left group cursor-pointer"
            >
              <div className="w-6 h-6 rounded-lg bg-sphera-green/10 text-sphera-green flex items-center justify-center shrink-0">
                <DownloadSimple className="w-3.5 h-3.5" weight="bold" />
              </div>
              <div className="flex-1 truncate">
                <div className="font-semibold">{t('sidebar.installAppTitle')}</div>
                <div className="text-[10px] text-sphera-text-muted truncate">{t('sidebar.installAppDesc')}</div>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenHelp()
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-white hover:bg-sphera-surface-2 transition-colors text-left group cursor-pointer"
          >
            <div className="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center shrink-0">
              <HelpCircle className="w-3.5 h-3.5" />
            </div>
            <div className="flex-1 truncate">
              <div className="font-semibold">{t('sidebar.helpTitle')}</div>
              <div className="text-[10px] text-sphera-text-muted truncate">{t('sidebar.helpDesc')}</div>
            </div>
          </button>
        </div>

        {/* Logout */}
        <div className="pt-1.5 border-t border-sphera-border">
          <button
            type="button"
            onClick={() => {
              onClose()
              logout()
            }}
            className="w-full flex items-center justify-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('sidebar.logout')}</span>
          </button>
        </div>
      </div>
    </>
  )
}

interface SidebarSessionItem {
  id: string | number
  _type: 'session' | 'annale' | 'quiz' | 'chat'
  title?: string
  resource_title?: string
  source_filename?: string
  source_title?: string
  roomCode?: string
  updatedAt?: string
  updated_at?: string
  created_at?: string
  createdAt?: string
}

export function SidebarLayout() {
  const { t, i18n } = useTranslation('navigation')
  const { user, isAuthenticated, logout } = useSpheraAuth()
  const location = useLocation()
  const isLivePage = location.pathname.includes('/live')

  const { data: rawSessions = [], isLoading: isLoadingSessions } = useSessionsQuery()
  const { data: rawAnnales = [], isLoading: isLoadingAnnales } = useAnnalesQuery()
  const { data: rawQuiz = [], isLoading: isLoadingQuiz } = useQuizSessionsQuery()
  const { data: rawChats = [], isLoading: isLoadingChats } = useChatThreadsQuery()

  const isLoadingRecent = isLivePage ? isLoadingQuiz : (isLoadingSessions || isLoadingAnnales || isLoadingChats)

  const { recentSessions, allSearchItems } = React.useMemo<{
    recentSessions: SidebarSessionItem[]
    allSearchItems: SidebarSessionItem[]
  }>(() => {
    const sess: SidebarSessionItem[] = (rawSessions || [])
      .filter((s: any) => s.source_filename !== 'Discussion libre' && s.sourceFilename !== 'Discussion libre' && s.source_filename !== '__sphera_standalone_chat__' && s.sourceFilename !== '__sphera_standalone_chat__')
      .map((s: any) => {
        const isAnn = s.content?.isAnnaleWorkspace || s.content?.sections || s.content?.mode || (Array.isArray(s.artefacts) && s.artefacts.some((a: any) => a.type === 'annale_rapide' || a.type === 'annale_complete'))
        return { ...s, _type: isAnn ? 'annale' : 'session' }
      })
    const ann: SidebarSessionItem[] = (rawAnnales || []).map((a: any) => ({ ...a, _type: 'annale' }))
    const quiz: SidebarSessionItem[] = (rawQuiz || []).map((q: any) => ({ ...q, _type: 'quiz' }))
    const chats: SidebarSessionItem[] = (rawChats || []).map((c: any) => ({ ...c, _type: 'chat' }))

    const combined = [...sess, ...ann, ...chats, ...quiz].sort((a, b) => {
      const da = new Date(a.updatedAt || a.updated_at || a.created_at || a.createdAt || 0).getTime()
      const db = new Date(b.updatedAt || b.updated_at || b.created_at || b.createdAt || 0).getTime()
      return db - da
    })

    const standard = [...sess, ...ann, ...chats].sort((a, b) => {
      const da = new Date(a.updatedAt || a.updated_at || a.created_at || a.createdAt || 0).getTime()
      const db = new Date(b.updatedAt || b.updated_at || b.created_at || b.createdAt || 0).getTime()
      return db - da
    })

    return {
      recentSessions: isLivePage ? quiz : standard,
      allSearchItems: combined,
    }
  }, [rawSessions, rawAnnales, rawQuiz, rawChats, isLivePage])

  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false)
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const [isMobileHeaderMenuOpen, setIsMobileHeaderMenuOpen] = useState(false)
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false)
  const [settingsInitialTab, setSettingsInitialTab] = useState<'profile' | 'quota'>('profile')
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false)

  const openSettingsAt = (tab: 'profile' | 'quota') => {
    setSettingsInitialTab(tab)
    setIsSettingsModalOpen(true)
  }
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('sphera_sidebar_collapsed') === 'true'
  })
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev
      localStorage.setItem('sphera_sidebar_collapsed', String(next))
      return next
    })
  }

  // Keyboard shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setIsSearchModalOpen(prev => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Listen to session events and invalidate TanStack Query
  useEffect(() => {
    const handleRefresh = () => {
      invalidateSpheraSessions()
    }
    window.addEventListener('sphera:session-created', handleRefresh)
    window.addEventListener('sphera:session-deleted', handleRefresh)

    return () => {
      window.removeEventListener('sphera:session-created', handleRefresh)
      window.removeEventListener('sphera:session-deleted', handleRefresh)
    }
  }, [])


  // Close mobile drawer & menus when route changes
  useEffect(() => {
    setMobileDrawerOpen(false)
    setIsMobileHeaderMenuOpen(false)
  }, [location.pathname, location.search])

  // Listen to open mobile sidebar requests from full-height views like Chat
  useEffect(() => {
    const handleOpenMobile = () => setMobileDrawerOpen(true)
    window.addEventListener('sphera:open-mobile-sidebar', handleOpenMobile)
    return () => window.removeEventListener('sphera:open-mobile-sidebar', handleOpenMobile)
  }, [])

  const isSessionPage =
    location.pathname.startsWith('/sessions/') ||
    location.pathname.startsWith('/annales/') ||
    location.pathname.startsWith('/create') ||
    location.pathname.startsWith('/chat')

  const isChatHomeActive = location.pathname === '/app' || location.pathname.startsWith('/chat')
  const isSubjectsActive = location.pathname.startsWith('/subjects')
  const isPlanActive = location.pathname.startsWith('/plan')
  const isLiveActive = location.pathname.startsWith('/live')

  return (
    <div className="flex h-[100dvh] bg-sphera-bg overflow-hidden font-sans">
      {/* Mobile Floating Top Controls (Screens < md — Claude-style floating circles, no header bar) */}
      {!isSessionPage && (
        <div className="md:hidden fixed top-0 left-0 right-0 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] px-3.5 flex items-center justify-between z-30 pointer-events-none">
          {/* Left Circle: Menu Burger */}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="pointer-events-auto w-11 h-11 rounded-full bg-sphera-surface-2/85 backdrop-blur-xl border border-sphera-border/80 shadow-[0_6px_20px_rgba(0,0,0,0.35)] flex items-center justify-center text-white/90 hover:text-white hover:border-sphera-green/45 active:scale-95 transition-all"
            aria-label={t('sidebar.openMenu')}
            title="Historique & Récents"
          >
            <Menu className="w-[22px] h-[22px]" />
          </button>

          {/* Right Circles: Search + Full Avatar */}
          <div className="pointer-events-auto flex items-center gap-2.5 relative">
            <button
              type="button"
              onClick={() => setIsSearchModalOpen(true)}
              className="w-11 h-11 rounded-full bg-sphera-surface-2/85 backdrop-blur-xl border border-sphera-border/80 shadow-[0_6px_20px_rgba(0,0,0,0.35)] flex items-center justify-center text-white/90 hover:text-white hover:border-sphera-green/45 active:scale-95 transition-all"
              aria-label={t('sidebar.searchTooltip')}
              title={t('sidebar.searchTooltip')}
            >
              <Search className="w-[19px] h-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => setIsMobileHeaderMenuOpen((prev) => !prev)}
              className="w-11 h-11 rounded-full overflow-hidden bg-sphera-surface-2/85 backdrop-blur-xl border border-sphera-border/80 shadow-[0_6px_20px_rgba(0,0,0,0.35)] flex items-center justify-center transition-all hover:ring-2 hover:ring-sphera-green/50 active:scale-95"
              aria-label={t('sidebar.myAccount')}
              title={t('sidebar.myAccount')}
            >
              <UserAvatar user={user} className="w-full h-full" fallbackClassName="text-sm" />
            </button>
            <UserProfileMenu
              isOpen={isMobileHeaderMenuOpen}
              onClose={() => setIsMobileHeaderMenuOpen(false)}
              onOpenSettings={() => openSettingsAt('profile')}
              onOpenInvite={() => openSettingsAt('quota')}
              onOpenHelp={() => setIsHelpModalOpen(true)}
              user={user}
              logout={logout}
              className="fixed top-[calc(4.1rem+env(safe-area-inset-top,0px))] right-3.5 w-64"
            />
          </div>
        </div>
      )}

      {/* Mobile Drawer Overlay */}
      {mobileDrawerOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/70 backdrop-blur-sm z-40 transition-opacity animate-in fade-in"
          onClick={() => setMobileDrawerOpen(false)}
        />
      )}

      {/* Mobile Drawer Sidebar */}
      <div
        className={`md:hidden fixed top-0 bottom-0 left-0 w-72 bg-sphera-surface-2 border-r border-sphera-border z-50 flex flex-col safe-pt safe-pb transition-transform duration-300 ${
          mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Mobile Drawer Header */}
        <div className="h-16 flex items-center justify-between px-5 border-b border-sphera-border shrink-0">
          <Link to="/app" className="flex items-center gap-2.5">
            <img src="/sphera_logo.svg" alt="Sphera logo" className="h-7 w-auto dark-logo" />
            <img src="/sphera_logo.svg" alt="Sphera logo" className="h-7 w-auto light-logo" />
            <span className="font-display font-bold text-lg text-white tracking-tight">Sphera</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
            aria-label={t('sidebar.closeMenu')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile Drawer Content */}
        <div className="p-4 border-b border-sphera-border shrink-0 space-y-3">
          {/* Search Button */}
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false)
              setIsSearchModalOpen(true)
            }}
            className="w-full bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border rounded-xl px-3.5 py-2 text-xs text-sphera-text-muted hover:text-white transition-all flex items-center justify-between group shadow-sm"
          >
            <span className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-sphera-text-muted group-hover:text-sphera-green transition-colors" />
              <span>{t('sidebar.searchPlaceholder')}</span>
            </span>
            <kbd className="px-1.5 py-0.5 bg-sphera-bg border border-sphera-border rounded text-[9px] font-mono text-sphera-text-muted">
              ⌘K
            </kbd>
          </button>

          <Link
            to="/create"
            onClick={() => setMobileDrawerOpen(false)}
            className="flex items-center gap-2.5 w-full px-3.5 py-2.5 bg-sphera-green text-black font-semibold rounded-xl text-xs hover:bg-sphera-green-hover transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Importer un cours / annale</span>
          </Link>

          <div className="space-y-1">
            <Link
              to="/app"
              onClick={() => setMobileDrawerOpen(false)}
              className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl border transition-all text-xs font-medium ${
                isChatHomeActive
                  ? 'border-sphera-green/50 bg-sphera-surface text-white'
                  : 'border-transparent text-sphera-text-muted hover:text-white hover:bg-sphera-surface'
              }`}
            >
              <ChatCircle weight={isChatHomeActive ? 'duotone' : 'regular'} className="w-4 h-4 shrink-0 text-sphera-green" />
              <span>Chat (Accueil)</span>
            </Link>
            <Link
              to="/subjects"
              onClick={() => setMobileDrawerOpen(false)}
              className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl border transition-all text-xs font-medium ${
                isSubjectsActive
                  ? 'border-sphera-green/50 bg-sphera-surface text-white'
                  : 'border-transparent text-sphera-text-muted hover:text-white hover:bg-sphera-surface'
              }`}
            >
              <BookOpen weight={isSubjectsActive ? 'duotone' : 'regular'} className="w-4 h-4 shrink-0 text-sphera-green" />
              <span>Mes Matières</span>
            </Link>
            <Link
              to="/plan"
              onClick={() => setMobileDrawerOpen(false)}
              className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl border transition-all text-xs font-medium ${
                isPlanActive
                  ? 'border-sphera-green/50 bg-sphera-surface text-white'
                  : 'border-transparent text-sphera-text-muted hover:text-white hover:bg-sphera-surface'
              }`}
            >
              <CalendarCheck weight={isPlanActive ? 'duotone' : 'regular'} className="w-4 h-4 shrink-0 text-sphera-green" />
              <span>Planning</span>
            </Link>
            <Link
              to="/live"
              onClick={() => setMobileDrawerOpen(false)}
              className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl border transition-all text-xs font-medium ${
                isLiveActive
                  ? 'border-sphera-green/50 bg-sphera-green/10 text-sphera-green'
                  : 'border-transparent text-sphera-text-muted hover:text-white hover:bg-sphera-surface'
              }`}
            >
              <Zap weight={isLiveActive ? 'duotone' : 'regular'} className="w-4 h-4 shrink-0 text-sphera-green" />
              <span>{t('sidebar.spheraLive')}</span>
            </Link>
          </div>

          <QuotaIndicator className="w-full justify-center" align="left" />
        </div>

        {/* Mobile Drawer Recents (Scrollable) */}
        <div className="flex-1 overflow-y-auto px-3 py-3 min-h-0 custom-scrollbar">
          <div className="px-2 mb-2 flex items-center justify-between text-[11px] font-semibold text-sphera-text-muted uppercase tracking-wider">
            <span>{isLivePage ? t('sidebar.recentQuiz') : t('sidebar.recentSessions')}</span>
            {recentSessions.length > 0 && <span className="text-[10px] lowercase font-normal">{recentSessions.length}</span>}
          </div>

          <div className="space-y-1">
            {isLoadingRecent && recentSessions.length === 0 ? (
              <div className="space-y-2 px-1 py-1">
                {[1, 2, 3, 4].map(idx => (
                  <div key={idx} className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-sphera-surface/30 animate-pulse">
                    <div className="w-4 h-4 rounded bg-sphera-surface-2 shrink-0" />
                    <div className="flex-1 space-y-1">
                      <div className="h-3 bg-sphera-surface-2 rounded w-3/4" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recentSessions.length === 0 ? (
              <div className="px-3 py-4 text-xs text-sphera-text-muted italic text-center">
                {t('sidebar.noDocuments')}
              </div>
            ) : (
              recentSessions.map(session => {
                const title = session.resource_title || session.title || session.source_filename || session.source_title || (session._type === 'annale' ? t('sidebar.annaleItem', { id: session.id }) : t('sidebar.sessionItem', { id: session.id }))
                if (isLivePage) {
                  return (
                    <Link
                      key={`quiz-m-${session.id}`}
                      to={`/live/host?code=${session.roomCode}&reset=1`}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors truncate ${
                        location.search.includes(`code=${session.roomCode}`)
                          ? 'bg-sphera-surface text-white'
                          : 'text-sphera-text-muted hover:bg-sphera-surface hover:text-white'
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5 shrink-0 text-sphera-green" />
                      <span className="truncate">{session.title || t('sidebar.quizItem', { code: session.roomCode })}</span>
                    </Link>
                  )
                } else {
                  const isChat = session._type === 'chat'
                  const isAnnale = session._type === 'annale'
                  const encodedId = encodeHashId(session.id) || session.id
                  const sessionPath = isChat ? `/chat/${encodedId}` : `/${isAnnale ? 'annales' : 'sessions'}/${encodedId}`
                  const legacyPath = isChat ? `/chat/${session.id}` : `/${isAnnale ? 'annales' : 'sessions'}/${session.id}`
                  const isActive = location.pathname === sessionPath || location.pathname === legacyPath
                  return (
                    <Link
                      key={`sess-m-${session._type}-${session.id}`}
                      to={sessionPath}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors truncate ${
                        isActive
                          ? 'bg-sphera-surface text-white'
                          : 'text-sphera-text-muted hover:bg-sphera-surface hover:text-white'
                      }`}
                    >
                      {isChat ? (
                        <ChatCircle className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                      ) : isAnnale ? (
                        <Exam className="w-3.5 h-3.5 shrink-0 text-orange-400" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5 shrink-0 text-sphera-green" />
                      )}
                      <span className="truncate">{title}</span>
                    </Link>
                  )
                }
              })
            )}
          </div>
        </div>

        {/* Mobile Drawer Footer */}
        <div className="p-3 border-t border-sphera-border bg-sphera-surface-2 shrink-0 relative">
          <UserProfileMenu
            isOpen={isUserMenuOpen}
            onClose={() => setIsUserMenuOpen(false)}
            onOpenSettings={() => openSettingsAt('profile')}
            onOpenInvite={() => openSettingsAt('quota')}
            onOpenHelp={() => setIsHelpModalOpen(true)}
            user={user}
            logout={logout}
            className="absolute bottom-full left-3 right-3 mb-2"
          />
          <button
            type="button"
            onClick={() => setIsUserMenuOpen(prev => !prev)}
            className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-sphera-surface border border-sphera-border hover:border-sphera-green/40 transition-all text-left group"
          >
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt="Avatar"
                className="w-9 h-9 rounded-full object-cover border border-sphera-border shrink-0 shadow-sm"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-sphera-surface-2 flex items-center justify-center text-xs font-bold border border-sphera-border text-white shrink-0 group-hover:border-sphera-green/50 transition-colors">
                {user?.first_name?.[0]?.toUpperCase() || user?.username?.[0]?.toUpperCase() || 'U'}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                {user?.first_name || user?.last_name
                  ? `${user.first_name || ''} ${user.last_name || ''}`.trim()
                  : user?.username}
              </p>
              <p className="text-[10px] text-sphera-text-muted truncate">
                {t('sidebar.accountSettings')}
              </p>
            </div>
            <MoreVertical className="w-4 h-4 text-sphera-text-muted group-hover:text-white shrink-0" />
          </button>
        </div>
      </div>

      {/* Desktop Sidebar */}
      <aside
        className={`border-r border-sphera-border bg-sphera-surface-2 hidden md:flex flex-col transition-all duration-300 ease-in-out shrink-0 ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* Header (Logo + Collapse Button) */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-sphera-border shrink-0">
          {!isCollapsed ? (
            <Link to="/app" className="flex items-center gap-3 min-w-0">
              <img src="/sphera_logo.svg" alt="Sphera logo" className="h-8 w-auto shrink-0 dark-logo" />
              <img src="/sphera_logo.svg" alt="Sphera logo" className="h-8 w-auto shrink-0 light-logo" />
              <div className="flex flex-col min-w-0">
                <span className="font-display font-bold text-lg text-white tracking-tight leading-none truncate">
                  Sphera
                </span>
                <span className="text-[10px] font-medium text-sphera-text-muted mt-1 opacity-70 truncate">
                  {t('byCs')}
                </span>
              </div>
            </Link>
          ) : (
            <Link to="/app" className="mx-auto" title="Sphera App">
              <img src="/sphera_logo.svg" alt="Sphera logo" className="h-7 w-auto dark-logo" />
              <img src="/sphera_logo.svg" alt="Sphera logo" className="h-7 w-auto light-logo" />
            </Link>
          )}

          <button
            type="button"
            onClick={toggleCollapse}
            className={`p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors ${
              isCollapsed ? 'hidden' : 'block'
            }`}
            title={t('sidebar.collapse')}
            aria-label={t('sidebar.collapse')}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Collapsed Expand Trigger button */}
        {isCollapsed && (
          <div className="px-3 pt-3 flex justify-center shrink-0">
            <button
              type="button"
              onClick={toggleCollapse}
              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors w-full flex justify-center"
              title={t('sidebar.expand')}
              aria-label={t('sidebar.expand')}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Top Section (Fixed): Search, Buttons, Quota */}
        <div className={`p-3 border-b border-sphera-border/50 shrink-0 ${isCollapsed ? 'space-y-2' : 'space-y-2.5'}`}>
          {!isCollapsed ? (
            <>
              {/* Search Button */}
              <button
                type="button"
                onClick={() => setIsSearchModalOpen(true)}
                className="w-full bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/50 rounded-xl px-3 py-2 text-xs text-sphera-text-muted hover:text-white transition-all flex items-center justify-between group shadow-sm"
              >
                <span className="flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-sphera-text-muted group-hover:text-sphera-green transition-colors" />
                  <span>{t('sidebar.searchPlaceholder')}</span>
                </span>
                <kbd className="inline-block px-1.5 py-0.5 bg-sphera-bg border border-sphera-border rounded text-[9px] font-mono text-sphera-text-muted group-hover:text-white">
                  ⌘K
                </kbd>
              </button>

              {/* Primary Action: Quick Import */}
              <Link
                to="/create"
                className="flex items-center justify-center gap-2 w-full px-3 py-2 bg-sphera-green text-black font-semibold rounded-xl text-xs hover:bg-sphera-green-hover transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Importer un cours</span>
              </Link>

              {/* Unified 4-Pillar Navigation */}
              <nav aria-label="Navigation principale" className="space-y-1">
                <Link
                  to="/app"
                  className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl border transition-all text-xs font-medium ${
                    isChatHomeActive
                      ? 'border-sphera-green/45 bg-sphera-surface text-white shadow-sm'
                      : 'border-transparent text-sphera-text-muted hover:text-white hover:bg-sphera-surface/70'
                  }`}
                >
                  <ChatCircle weight={isChatHomeActive ? 'duotone' : 'regular'} className="w-4 h-4 shrink-0 text-sphera-green" />
                  <span>Chat</span>
                </Link>

                <Link
                  to="/subjects"
                  className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl border transition-all text-xs font-medium ${
                    isSubjectsActive
                      ? 'border-sphera-green/45 bg-sphera-surface text-white shadow-sm'
                      : 'border-transparent text-sphera-text-muted hover:text-white hover:bg-sphera-surface/70'
                  }`}
                >
                  <BookOpen weight={isSubjectsActive ? 'duotone' : 'regular'} className="w-4 h-4 shrink-0 text-sphera-green" />
                  <span>Matières</span>
                </Link>

                <Link
                  to="/plan"
                  className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl border transition-all text-xs font-medium ${
                    isPlanActive
                      ? 'border-sphera-green/45 bg-sphera-surface text-white shadow-sm'
                      : 'border-transparent text-sphera-text-muted hover:text-white hover:bg-sphera-surface/70'
                  }`}
                >
                  <CalendarCheck weight={isPlanActive ? 'duotone' : 'regular'} className="w-4 h-4 shrink-0 text-sphera-green" />
                  <span>Planning</span>
                </Link>

                <Link
                  to="/live"
                  className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl border transition-all text-xs font-medium ${
                    isLiveActive
                      ? 'border-sphera-green/45 bg-sphera-green/10 text-sphera-green shadow-sm'
                      : 'border-transparent text-sphera-text-muted hover:text-white hover:bg-sphera-surface/70'
                  }`}
                >
                  <Zap weight={isLiveActive ? 'duotone' : 'regular'} className="w-4 h-4 shrink-0 text-sphera-green" />
                  <span>{t('sidebar.spheraLive')}</span>
                </Link>
              </nav>

              <QuotaIndicator className="w-full" align="left" />
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setIsSearchModalOpen(true)}
                className="w-10 h-10 rounded-xl bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border flex items-center justify-center text-sphera-text-muted hover:text-white transition-colors"
                title={t('sidebar.searchTooltip')}
              >
                <Search className="w-4 h-4" />
              </button>

              <Link
                to="/create"
                className="w-10 h-10 rounded-xl bg-sphera-green hover:bg-sphera-green-hover text-black flex items-center justify-center shadow-sm transition-colors"
                title="Importer un cours"
              >
                <Plus className="w-5 h-5" />
              </Link>

              <Link
                to="/app"
                className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${
                  isChatHomeActive
                    ? 'border-sphera-green/50 bg-sphera-surface text-white'
                    : 'border-sphera-border text-sphera-text-muted hover:text-white hover:bg-sphera-surface'
                }`}
                title="Chat (Accueil)"
              >
                <ChatCircle weight={isChatHomeActive ? 'duotone' : 'regular'} className="w-4 h-4 text-sphera-green" />
              </Link>

              <Link
                to="/subjects"
                className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${
                  isSubjectsActive
                    ? 'border-sphera-green/50 bg-sphera-surface text-white'
                    : 'border-sphera-border text-sphera-text-muted hover:text-white hover:bg-sphera-surface'
                }`}
                title="Mes Matières"
              >
                <BookOpen weight={isSubjectsActive ? 'duotone' : 'regular'} className="w-4 h-4 text-sphera-green" />
              </Link>

              <Link
                to="/plan"
                className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${
                  isPlanActive
                    ? 'border-sphera-green/50 bg-sphera-surface text-white'
                    : 'border-sphera-border text-sphera-text-muted hover:text-white hover:bg-sphera-surface'
                }`}
                title="Planning de révision"
              >
                <CalendarCheck weight={isPlanActive ? 'duotone' : 'regular'} className="w-4 h-4 text-sphera-green" />
              </Link>

              <Link
                to="/live"
                className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all ${
                  isLiveActive
                    ? 'border-sphera-green/50 bg-sphera-green/15 text-sphera-green'
                    : 'border-sphera-green/30 text-sphera-green hover:bg-sphera-green/10'
                }`}
                title={t('sidebar.spheraLive')}
              >
                <Zap weight={isLiveActive ? 'duotone' : 'regular'} className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>

        {/* Middle Section (Récents): Independently Scrollable */}
        <div className="flex-1 overflow-y-auto px-2 py-3 min-h-0 custom-scrollbar">
          {!isCollapsed ? (
            <>
              <div className="px-2 mb-2 flex items-center justify-between text-[10px] font-semibold text-sphera-text-muted uppercase tracking-wider">
                <span>{isLivePage ? t('sidebar.recentQuiz') : t('sidebar.recentSessions')}</span>
                {recentSessions.length > 0 && <span className="text-[10px] lowercase font-normal">{recentSessions.length}</span>}
              </div>

              <div className="space-y-1">
                {isLoadingRecent && recentSessions.length === 0 ? (
                  <div className="space-y-2 px-1 py-1">
                    {[1, 2, 3, 4, 5].map(idx => (
                      <div key={idx} className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-sphera-surface/30 animate-pulse">
                        <div className="w-3.5 h-3.5 rounded bg-sphera-surface-2 shrink-0" />
                        <div className="flex-1 space-y-1">
                          <div className="h-3 bg-sphera-surface-2 rounded w-4/5" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : recentSessions.length === 0 ? (
                  <div className="px-2 py-4 text-xs text-sphera-text-muted italic text-center">
                    {t('sidebar.noDocuments')}
                  </div>
                ) : (
                  recentSessions.map(session => {
                    const title = session.resource_title || session.title || session.source_filename || session.source_title || (session._type === 'annale' ? t('sidebar.annaleItem', { id: session.id }) : t('sidebar.sessionItem', { id: session.id }))
                    if (isLivePage) {
                      return (
                        <Link
                          key={`quiz-${session.id}`}
                          to={`/live/host?code=${session.roomCode}&reset=1`}
                          className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors truncate ${
                            location.search.includes(`code=${session.roomCode}`)
                              ? 'bg-sphera-surface text-white'
                              : 'text-sphera-text-muted hover:bg-sphera-surface hover:text-white'
                          }`}
                          title={session.title || t('sidebar.quizItem', { code: session.roomCode })}
                        >
                          <Zap className="w-3.5 h-3.5 shrink-0 text-sphera-green" />
                          <span className="truncate">{session.title || t('sidebar.quizItem', { code: session.roomCode })}</span>
                        </Link>
                      )
                    } else {
                      const isChat = session._type === 'chat'
                      const isAnnale = session._type === 'annale'
                      const encodedId = encodeHashId(session.id) || session.id
                      const sessionPath = isChat ? `/chat/${encodedId}` : `/${isAnnale ? 'annales' : 'sessions'}/${encodedId}`
                      const legacyPath = isChat ? `/chat/${session.id}` : `/${isAnnale ? 'annales' : 'sessions'}/${session.id}`
                      const isActive = location.pathname === sessionPath || location.pathname === legacyPath
                      return (
                        <Link
                          key={`${session._type}-${session.id}`}
                          to={sessionPath}
                          className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors truncate ${
                            isActive
                              ? 'bg-sphera-surface text-white'
                              : 'text-sphera-text-muted hover:bg-sphera-surface hover:text-white'
                          }`}
                          title={title}
                        >
                          {isChat ? (
                            <ChatCircle className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                          ) : isAnnale ? (
                            <Exam className="w-3.5 h-3.5 shrink-0 text-orange-400" />
                          ) : (
                            <BookOpen className="w-3.5 h-3.5 shrink-0 text-sphera-green" />
                          )}
                          <span className="truncate">{title}</span>
                        </Link>
                      )
                    }
                  })
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              {isLoadingRecent && recentSessions.length === 0 ? (
                [1, 2, 3, 4].map(idx => (
                  <div key={idx} className="w-9 h-9 rounded-lg bg-sphera-surface/40 animate-pulse" />
                ))
              ) : (
                recentSessions.slice(0, 10).map(session => {
                  const isChat = session._type === 'chat'
                  const isAnnale = session._type === 'annale'
                  const encodedId = encodeHashId(session.id) || session.id
                  const sessionPath = isChat ? `/chat/${encodedId}` : `/${isAnnale ? 'annales' : 'sessions'}/${encodedId}`
                  const legacyPath = isChat ? `/chat/${session.id}` : `/${isAnnale ? 'annales' : 'sessions'}/${session.id}`
                  const isCurrent = isLivePage
                    ? location.search.includes(`code=${session.roomCode}`)
                    : (location.pathname === sessionPath || location.pathname === legacyPath)
                  const link = isLivePage
                    ? `/live/host?code=${session.roomCode}&reset=1`
                    : sessionPath
                  const title = session.resource_title || session.title || session.source_filename || session.source_title || t('sidebar.docItem', { id: session.id })

                  return (
                    <Link
                      key={`col-${session.id}`}
                      to={link}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                        isCurrent ? 'bg-sphera-surface text-white' : 'text-sphera-text-muted hover:bg-sphera-surface hover:text-white'
                      }`}
                      title={title}
                    >
                      {isLivePage ? (
                        <Zap className="w-4 h-4 text-sphera-green" />
                      ) : isChat ? (
                        <ChatCircle className="w-4 h-4 text-sky-400" />
                      ) : isAnnale ? (
                        <Exam className="w-4 h-4 text-orange-400" />
                      ) : (
                        <BookOpen className="w-4 h-4 text-sphera-green" />
                      )}
                    </Link>
                  )
                })
              )}
            </div>
          )}
        </div>

        {/* Bottom Section (Fixed): User Profile Interactive Trigger */}
        <div className="p-3 border-t border-sphera-border bg-sphera-surface-2 shrink-0 relative">
          <UserProfileMenu
            isOpen={isUserMenuOpen}
            onClose={() => setIsUserMenuOpen(false)}
            onOpenSettings={() => openSettingsAt('profile')}
            onOpenInvite={() => openSettingsAt('quota')}
            onOpenHelp={() => setIsHelpModalOpen(true)}
            user={user}
            logout={logout}
            className={isCollapsed ? 'fixed bottom-4 left-20 w-64' : 'absolute bottom-full left-3 right-3 mb-2'}
          />
          {!isCollapsed ? (
            <button
              type="button"
              onClick={() => setIsUserMenuOpen(prev => !prev)}
              className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-sphera-surface border border-sphera-border hover:border-sphera-green/40 hover:bg-sphera-surface/90 transition-all text-left group"
            >
              <UserAvatar
                user={user}
                className="w-8 h-8 border border-sphera-border shadow-sm group-hover:border-sphera-green/50 transition-colors"
                fallbackClassName="text-xs"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                  {user?.first_name || user?.last_name
                    ? `${user.first_name || ''} ${user.last_name || ''}`.trim()
                    : user?.username}
                </p>
                <p className="text-[10px] text-sphera-text-muted truncate">
                  {t('sidebar.accountSettings')}
                </p>
              </div>
              <MoreVertical className="w-4 h-4 text-sphera-text-muted group-hover:text-white shrink-0" />
            </button>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setIsUserMenuOpen(prev => !prev)}
                className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center transition-all hover:ring-2 hover:ring-sphera-green/40"
                title={t('sidebar.myAccount')}
              >
                <UserAvatar
                  user={user}
                  className="w-9 h-9 border border-sphera-border shadow-sm"
                  fallbackClassName="text-xs"
                />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main
        className={`flex-1 ${
          isSessionPage
            ? 'h-full flex flex-col min-h-0 overflow-hidden pt-0'
            : 'overflow-y-auto sphera-mobile-header-offset md:pt-0 pb-24 md:pb-0'
        } bg-sphera-bg relative safe-pb`}
      >
        <Outlet />
      </main>

      {/* Mobile Floating Centered Bottom Dock (4 Pillars — Full-width pills matching wider dock) */}
      {!isSessionPage && (
        <nav
          aria-label="Navigation mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 pointer-events-none px-3.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] flex justify-center"
        >
          <div className="pointer-events-auto w-full max-w-[400px] grid grid-cols-4 gap-1 p-1.5 rounded-full bg-sphera-surface-2/85 backdrop-blur-xl border border-sphera-border/80 shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
            <Link
              to="/app"
              className={`relative w-full flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full transition-colors ${
                isChatHomeActive
                  ? 'text-sphera-green bg-sphera-green/15'
                  : 'text-sphera-text-muted hover:text-white hover:bg-white/5'
              }`}
            >
              <ChatCircle weight={isChatHomeActive ? 'duotone' : 'regular'} className="w-5 h-5" />
              <span className="text-[10px] font-semibold leading-none">Chat</span>
            </Link>

            <Link
              to="/subjects"
              className={`relative w-full flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full transition-colors ${
                isSubjectsActive
                  ? 'text-sphera-green bg-sphera-green/15'
                  : 'text-sphera-text-muted hover:text-white hover:bg-white/5'
              }`}
            >
              <BookOpen weight={isSubjectsActive ? 'duotone' : 'regular'} className="w-5 h-5" />
              <span className="text-[10px] font-semibold leading-none">Matières</span>
            </Link>

            <Link
              to="/plan"
              className={`relative w-full flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full transition-colors ${
                isPlanActive
                  ? 'text-sphera-green bg-sphera-green/15'
                  : 'text-sphera-text-muted hover:text-white hover:bg-white/5'
              }`}
            >
              <CalendarCheck weight={isPlanActive ? 'duotone' : 'regular'} className="w-5 h-5" />
              <span className="text-[10px] font-semibold leading-none">Planning</span>
            </Link>

            <Link
              to="/live"
              className={`relative w-full flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full transition-colors ${
                isLiveActive
                  ? 'text-sphera-green bg-sphera-green/15'
                  : 'text-sphera-text-muted hover:text-white hover:bg-white/5'
              }`}
            >
              <Zap weight={isLiveActive ? 'duotone' : 'regular'} className="w-5 h-5" />
              <span className="text-[10px] font-semibold leading-none">Live</span>
            </Link>
          </div>
        </nav>
      )}

      {/* Global Search Modal */}
      <SearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        items={allSearchItems}
      />

      {/* Sphera Settings Modal */}
      <SpheraSettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        initialTab={settingsInitialTab}
      />

      {/* Shared Help, Feedback & Rating Modal */}
      <HelpCenterModal
        open={isHelpModalOpen}
        onOpenChange={setIsHelpModalOpen}
        brand="sphera"
        language={i18n.language}
        isAuthenticated={isAuthenticated}
        user={
          user
            ? {
                name: `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username,
                email: user.email,
                username: user.username,
              }
            : null
        }
        appVersion={APP_VERSION_WITH_BUILD}
        onSubmitFeedback={async (payload) => {
          await submitSpheraFeedback(payload)
        }}
        onLoadMyReview={(app) => getMySpheraReview(app)}
        onSubmitReview={async (payload) => {
          return (await submitSpheraReview(payload)) ?? undefined
        }}
      />
    </div>
  )
}
