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

      {/* ── Floating Glass Pill Header on Scroll ── */}
      <div
        className={`sticky top-0 z-50 w-full transition-all duration-300 ${
          scrolled ? 'pt-2.5 px-3 sm:px-6 pointer-events-none' : 'bg-[#090b0d]/95 border-b border-white/[0.07]'
        }`}
      >
        <header
          className={`sphera-stage-dark pointer-events-auto mx-auto transition-all duration-300 ${
            scrolled
              ? 'max-w-5xl rounded-2xl border border-white/[0.12] bg-[#0b0e11]/88 backdrop-blur-2xl shadow-[0_20px_54px_-18px_rgba(0,0,0,0.9)]'
              : 'max-w-7xl bg-transparent'
          }`}
        >
          <div
            className={`px-4 sm:px-6 flex items-center justify-between gap-4 transition-[height] duration-300 ${
              scrolled ? 'h-14' : 'h-16'
            }`}
          >
            <Link to="/" onClick={closeMenu} className="flex items-center gap-2.5 group shrink-0">
              <img
                src="/sphera_logo.svg"
                alt="Sphera"
                className="h-7 sm:h-8 w-auto transition-transform duration-200 group-hover:scale-105"
              />
              <span className="font-display font-bold text-lg sm:text-xl tracking-tight text-white">
                Sphera
              </span>
              <span className="text-[10px] font-mono font-semibold text-sphera-green bg-sphera-green/10 border border-sphera-green/25 px-2 py-0.5 rounded-full uppercase tracking-wider hidden sm:inline-block">
                {t('header.beta')}
              </span>
            </Link>

            {/* Center Nav (Desktop) with Spring Active Indicator */}
            <nav className="hidden md:flex items-center gap-1" aria-label="Navigation principale">
              {navItems.map((item) => {
                const active = isRouteActive(item.to)
                const Icon = item.icon
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`relative px-3 py-1.5 rounded-full text-sm font-medium transition-colors inline-flex items-center gap-1.5 ${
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
                        className={`relative z-10 w-3.5 h-3.5 ${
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
                className="px-3 py-1.5 text-sm font-medium text-sphera-text-muted hover:text-cs-orange transition-colors inline-flex items-center gap-1"
              >
                {t('header.campusSphere')}
                <ArrowUpRight className="w-3.5 h-3.5 opacity-70" />
              </a>
            </nav>

            {/* Right Actions */}
            <div className="flex items-center gap-3 relative">
              <LanguageSwitcher variant="minimal" />

              {isAuthenticated && user ? (
                <div className="hidden md:flex items-center gap-3">
                  <QuotaIndicator />
                  <Link
                    to="/app"
                    className="sphera-primary-btn text-xs sm:text-sm py-2 px-4 inline-flex items-center gap-1.5"
                  >
                    {t('header.dashboard')}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <div className="flex items-center gap-2 pl-2.5 border-l border-white/[0.1]">
                    <div className="w-8 h-8 rounded-full bg-white/[0.08] flex items-center justify-center text-xs font-bold border border-white/[0.12] text-white">
                      {user.first_name?.[0]?.toUpperCase() ||
                        user.username?.[0]?.toUpperCase() ||
                        'U'}
                    </div>
                    <button
                      type="button"
                      onClick={logout}
                      className="p-1.5 rounded-lg text-sphera-text-muted hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      title={t('header.logout')}
                      aria-label={t('header.logout')}
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="hidden md:flex items-center gap-3.5">
                  <Link
                    to="/login"
                    className="text-sm font-medium text-zinc-200 hover:text-white transition-colors"
                  >
                    {t('header.login')}
                  </Link>
                  <Link
                    to="/register"
                    className="sphera-primary-btn sphera-shimmer-btn text-sm py-2 px-4 inline-flex items-center gap-1.5"
                  >
                    {t('header.tryFree')}
                  </Link>
                </div>
              )}

              {/* Mobile Hamburger */}
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                className="inline-flex items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] p-2 text-zinc-200 hover:text-white hover:border-sphera-green/40 transition-colors md:hidden cursor-pointer"
                aria-label={t('header.openMenu')}
                aria-expanded={menuOpen}
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>

              {/* Mobile Drawer */}
              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.97 }}
                    transition={{ duration: 0.2 }}
                    className="absolute right-0 top-full mt-3 w-72 overflow-hidden rounded-2xl border border-white/[0.12] bg-[#101316]/98 backdrop-blur-2xl p-4 shadow-2xl shadow-black/75 md:hidden"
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
