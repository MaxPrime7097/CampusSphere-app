import React, { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { LanguageSwitcher } from '@cs/i18n'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowRight,
  ArrowUpRight,
  DeviceMobile,
  Lightning as Zap,
  List as Menu,
  SignOut as LogOut,
  X,
} from '@phosphor-icons/react'
import { useSpheraAuth } from '../../contexts/SpheraAuthContext'
import { QuotaIndicator } from '../app/QuotaIndicator'

export function SpheraHeader() {
  const { t } = useTranslation('landing')
  const { user, isAuthenticated, logout } = useSpheraAuth()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      return (
        typeof window !== 'undefined' &&
        sessionStorage.getItem('sphera_mobile_banner_dismissed') === '1'
      )
    } catch {
      return false
    }
  })

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const closeMenu = () => setMenuOpen(false)

  const dismissBanner = () => {
    setBannerDismissed(true)
    try {
      sessionStorage.setItem('sphera_mobile_banner_dismissed', '1')
    } catch {
      // ignore storage errors
    }
  }

  const showAnnouncement = pathname === '/' && !bannerDismissed

  const isRouteActive = (path: string) =>
    pathname === path || (path !== '/' && pathname.startsWith(path))

  const navItems = [
    { to: '/sphera-live', label: t('header.spheraLive'), icon: Zap, accent: true },
    { to: '/download', label: t('header.downloadApp'), icon: DeviceMobile, accent: false },
    { to: '/pricing', label: t('header.pricing'), icon: null, accent: false },
    { to: '/blogs', label: t('header.blog'), icon: null, accent: false },
  ]

  return (
    <>
      {/* ── Non-sticky dismissible announcement bar (Landing only) ── */}
      {showAnnouncement && (
        <div className="sphera-stage-dark w-full border-b border-sphera-green/20 bg-[#0d1611] px-4 py-2 text-center relative">
          <div className="container mx-auto max-w-7xl flex items-center justify-center pr-8">
            <Link
              to="/download"
              className="inline-flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-zinc-200 hover:text-white transition-colors group"
            >
              <span className="inline-flex items-center gap-1 rounded-full bg-sphera-green/15 border border-sphera-green/35 text-sphera-green font-semibold text-[10px] px-2 py-0.5 uppercase tracking-wider">
                <DeviceMobile className="w-3 h-3" weight="fill" /> {t('header.mobileBannerNew')}
              </span>
              <span className="text-zinc-200/90">{t('header.mobileBannerText')}</span>
              <span className="text-sphera-green font-semibold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                {t('header.mobileBannerAction')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label={t('header.dismissBanner')}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── Floating Glass Pill Header on Scroll (strict nowrap, zero overflow) ── */}
      <div
        className={`sticky top-0 z-50 w-full transition-[padding,background-color] duration-300 ${
          scrolled
            ? 'pt-2.5 px-3 sm:px-5 pointer-events-none'
            : 'bg-[#090b0d]/95 border-b border-white/[0.07]'
        }`}
      >
        <header
          className={`sphera-stage-dark pointer-events-auto mx-auto transition-[max-width,border-radius,background-color,box-shadow] duration-300 ${
            scrolled
              ? 'max-w-6xl rounded-2xl border border-white/[0.12] bg-[#0b0e11]/90 backdrop-blur-2xl shadow-[0_20px_54px_-18px_rgba(0,0,0,0.9)]'
              : 'max-w-7xl bg-transparent'
          }`}
        >
          <div
            className={`px-4 sm:px-5 flex items-center justify-between gap-3 transition-[height] duration-300 ${
              scrolled ? 'h-14' : 'h-16'
            }`}
          >
            <Link
              to="/"
              onClick={closeMenu}
              className="flex items-center gap-2 group shrink-0 whitespace-nowrap"
            >
              <img
                src="/sphera_logo.svg"
                alt="Sphera"
                className="h-7 w-auto shrink-0 transition-transform duration-200 group-hover:scale-105"
              />
              <span className="font-display font-bold text-lg tracking-tight text-white">
                Sphera
              </span>
              {!scrolled && (
                <span className="text-[10px] font-mono font-semibold text-sphera-green bg-sphera-green/10 border border-sphera-green/25 px-2 py-0.5 rounded-full uppercase tracking-wider hidden xl:inline-block">
                  {t('header.beta')}
                </span>
              )}
            </Link>

            {/* Center Nav (Desktop) — strict whitespace-nowrap */}
            <nav
              className="hidden lg:flex items-center gap-0.5 min-w-0"
              aria-label="Navigation principale"
            >
              {navItems.map((item) => {
                const active = isRouteActive(item.to)
                const Icon = item.icon
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`relative px-2.5 xl:px-3 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
                      active
                        ? 'text-white'
                        : item.accent
                          ? 'text-sphera-green/90 hover:text-sphera-green'
                          : 'text-sphera-text-muted hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="header-active-nav"
                        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-white/[0.08] border border-white/[0.1]"
                      />
                    )}
                    {Icon && (
                      <Icon
                        className={`relative z-10 w-3.5 h-3.5 shrink-0 ${
                          item.accent || active ? 'text-sphera-green' : ''
                        }`}
                        weight={item.accent ? 'fill' : 'bold'}
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                )
              })}

              <a
                href="https://campussphere.app/cs"
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 text-[13px] font-medium text-sphera-text-muted hover:text-cs-orange transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                {t('header.campusSphere')}
                <ArrowUpRight className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </a>
            </nav>

            {/* Right Actions — strict shrink-0 & whitespace-nowrap */}
            <div className="flex items-center gap-2.5 relative shrink-0">
              <LanguageSwitcher variant="minimal" />

              {isAuthenticated && user ? (
                <div className="hidden lg:flex items-center gap-2.5 shrink-0">
                  {!scrolled && (
                    <div className="hidden xl:block">
                      <QuotaIndicator />
                    </div>
                  )}
                  <Link
                    to="/app"
                    className="sphera-primary-btn text-xs py-2 px-3.5 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <span>{t('header.dashboard')}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </Link>
                  <div className="flex items-center gap-1.5 pl-2 border-l border-white/[0.1] shrink-0">
                    <div className="w-7 h-7 rounded-full bg-white/[0.08] flex items-center justify-center text-xs font-bold border border-white/[0.12] text-white shrink-0">
                      {user.first_name?.[0]?.toUpperCase() ||
                        user.username?.[0]?.toUpperCase() ||
                        'U'}
                    </div>
                    <button
                      type="button"
                      onClick={logout}
                      className="p-1.5 rounded-lg text-sphera-text-muted hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                      title={t('header.logout')}
                      aria-label={t('header.logout')}
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="hidden lg:flex items-center gap-3 shrink-0">
                  <Link
                    to="/login"
                    className="text-[13px] font-medium text-zinc-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    {t('header.login')}
                  </Link>
                  <Link
                    to="/register"
                    className="sphera-primary-btn sphera-shimmer-btn text-[13px] py-2 px-3.5 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    {t('header.tryFree')}
                  </Link>
                </div>
              )}

              {/* Mobile / Tablet Hamburger */}
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                className="inline-flex items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] p-2 text-zinc-200 hover:text-white hover:border-sphera-green/40 transition-colors lg:hidden cursor-pointer shrink-0"
                aria-label={t('header.openMenu')}
                aria-expanded={menuOpen}
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>

              {/* Mobile / Tablet Drawer */}
              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.97 }}
                    transition={{ duration: 0.2 }}
                    className="absolute right-0 top-full mt-3 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/[0.12] bg-[#101316]/98 backdrop-blur-2xl p-4 shadow-2xl shadow-black/75 lg:hidden"
                  >
                    <div className="space-y-1.5">
                      <Link
                        to="/sphera-live"
                        onClick={closeMenu}
                        className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-sphera-green hover:bg-white/[0.06] transition-colors"
                      >
                        <Zap className="w-4 h-4" weight="fill" /> {t('header.spheraLive')}
                      </Link>
                      <Link
                        to="/download"
                        onClick={closeMenu}
                        className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-100 hover:bg-white/[0.06] transition-colors"
                      >
                        <DeviceMobile className="w-4 h-4 text-sphera-green" weight="bold" />{' '}
                        {t('header.downloadApp')}
                      </Link>
                      <Link
                        to="/pricing"
                        onClick={closeMenu}
                        className="block rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-100 hover:bg-white/[0.06] transition-colors"
                      >
                        {t('header.pricing')}
                      </Link>
                      <Link
                        to="/blogs"
                        onClick={closeMenu}
                        className="block rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-100 hover:bg-white/[0.06] transition-colors"
                      >
                        {t('header.blog')}
                      </Link>
                      <a
                        href="https://campussphere.app/cs"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={closeMenu}
                        className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-sphera-text-muted hover:bg-white/[0.06] hover:text-cs-orange transition-colors"
                      >
                        <span>{t('header.campusSphere')}</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </a>
                    </div>

                    <div className="mt-3 pt-3 border-t border-white/[0.08] space-y-2">
                      {isAuthenticated && user ? (
                        <>
                          <Link
                            to="/app"
                            onClick={closeMenu}
                            className="sphera-primary-btn w-full py-2.5 text-sm flex items-center justify-center gap-2"
                          >
                            {t('header.dashboard')}
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              logout()
                              closeMenu()
                            }}
                            className="w-full rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer"
                          >
                            {t('header.logout')}
                          </button>
                        </>
                      ) : (
                        <>
                          <Link
                            to="/login"
                            onClick={closeMenu}
                            className="block w-full text-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2.5 text-sm font-semibold text-white hover:border-sphera-green/40 transition-colors"
                          >
                            {t('header.login')}
                          </Link>
                          <Link
                            to="/register"
                            onClick={closeMenu}
                            className="sphera-primary-btn block w-full text-center py-2.5 text-sm"
                          >
                            {t('header.tryFree')}
                          </Link>
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>
      </div>
    </>
  )
}
