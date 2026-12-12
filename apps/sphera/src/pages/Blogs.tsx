import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { MotionConfig, motion } from 'motion/react'
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Clock,
  MagnifyingGlass,
  Sparkle as Sparkles,
  X,
} from '@phosphor-icons/react'
import { SpheraHeader } from '../components/layout/SpheraHeader'
import { SpheraFooter } from '../components/layout/SpheraFooter'
import { blogPosts } from '../data/blogs'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export default function Blogs(): JSX.Element {
  const { t } = useTranslation('blog')
  const [activeCategory, setActiveCategory] = useState<string>('Tous')
  const [searchQuery, setSearchQuery] = useState<string>('')

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
  }, [])

  const categories = useMemo(() => {
    const cats = Array.from(new Set(blogPosts.map((p) => p.category)))
    return ['Tous', ...cats]
  }, [])

  const featuredPost = useMemo(() => {
    return blogPosts.find((p) => p.isFeatured) || blogPosts[0]
  }, [])

  const secondaryPicks = useMemo(() => {
    return blogPosts.filter((p) => p.id !== featuredPost?.id).slice(0, 2)
  }, [featuredPost])

  const frontPageIds = useMemo(() => {
    const ids = new Set<string | number>()
    if (featuredPost) ids.add(featuredPost.id)
    secondaryPicks.forEach((p) => ids.add(p.id))
    return ids
  }, [featuredPost, secondaryPicks])

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredPosts = useMemo(() => {
    return blogPosts.filter((p) => {
      if (normalizedQuery) {
        const hay = `${p.title} ${p.excerpt} ${p.category}`.toLowerCase()
        if (!hay.includes(normalizedQuery)) return false
        if (activeCategory !== 'Tous' && p.category !== activeCategory) return false
        return true
      }
      if (activeCategory === 'Tous') {
        return !frontPageIds.has(p.id)
      }
      return p.category === activeCategory
    })
  }, [activeCategory, normalizedQuery, frontPageIds])

  const collectionJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: t('seo.listTitle'),
    description: t('seo.listDescription'),
    url: 'https://sphera.campussphere.app/blogs',
    publisher: {
      '@type': 'Organization',
      name: 'CampusSphere',
      url: 'https://campussphere.app/cs',
      logo: 'https://sphera.campussphere.app/sphera_logo.svg',
    },
    hasPart: blogPosts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.excerpt,
      url: `https://sphera.campussphere.app/blogs/${post.slug}`,
      image: post.imageUrl.startsWith('http')
        ? post.imageUrl
        : `https://sphera.campussphere.app${post.imageUrl}`,
      datePublished: post.isoDate || '2026-09-12T08:00:00+01:00',
    })),
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col min-h-screen bg-[#090b0d] font-sans selection:bg-sphera-green/30">
        <Helmet>
          <title>{t('seo.listTitle')}</title>
          <meta name="description" content={t('seo.listDescription')} />
          <link rel="canonical" href="https://sphera.campussphere.app/blogs" />

          <meta property="og:type" content="website" />
          <meta property="og:url" content="https://sphera.campussphere.app/blogs" />
          <meta property="og:title" content={t('seo.ogTitle')} />
          <meta property="og:description" content={t('seo.ogDescription')} />
          <meta property="og:image" content="https://sphera.campussphere.app/sphera_preview.png" />

          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:url" content="https://sphera.campussphere.app/blogs" />
          <meta name="twitter:title" content={t('seo.ogTitle')} />
          <meta name="twitter:description" content={t('seo.ogDescription')} />
          <meta name="twitter:image" content="https://sphera.campussphere.app/sphera_preview.png" />

          <script type="application/ld+json">{JSON.stringify(collectionJsonLd)}</script>
        </Helmet>

        <SpheraHeader />

        <main className="flex-1 overflow-x-clip">
          {/* ── ACT I: Magazine Front Page on Warm Ivory Paper ── */}
          <section className="sphera-stage-paper pt-12 pb-16 sm:pt-16 sm:pb-20 md:pt-20 md:pb-24 relative overflow-hidden">
            <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
              {/* Editorial Masthead */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6 pb-7 mb-9 border-b border-black/15">
                <div className="max-w-2xl">
                  <motion.p
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
                    className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-2.5"
                  >
                    {t('list.eyebrow')}
                  </motion.p>
                  <motion.h1
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.55, delay: 0.05, ease: EDITORIAL_EASE }}
                    className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-[-0.035em] sphera-ink leading-[1.03]"
                  >
                    {t('list.title')}
                  </motion.h1>
                </div>
                <p className="text-sm sm:text-base sphera-ink-muted max-w-md leading-relaxed">
                  {t('list.subtitle')}
                </p>
              </div>

              {/* Magazine Split: Lead Story (7 cols) + 2 Visual Editorial Picks (5 cols) */}
              {featuredPost && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                  <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.1, ease: EDITORIAL_EASE }}
                    className="lg:col-span-7"
                  >
                    <Link
                      to={`/blogs/${featuredPost.slug}`}
                      className="sphera-paper-card sphera-panel-lift group flex flex-col h-full rounded-3xl overflow-hidden"
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden relative bg-[#121619]">
                        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/55 to-transparent z-[5] pointer-events-none" />
                        <div className="absolute top-4 left-4 z-10 inline-flex items-center gap-1.5 bg-[#111513]/90 backdrop-blur-md text-sphera-green text-xs font-bold px-3.5 py-1.5 rounded-full shadow-lg border border-white/10">
                          <Sparkles className="w-3.5 h-3.5" weight="fill" /> {t('list.featured')}
                        </div>
                        <img
                          src={featuredPost.imageUrl}
                          alt={featuredPost.title}
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-6 sm:p-8 flex flex-col flex-1 justify-between">
                        <div>
                          <span className="font-mono text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
                            {featuredPost.category}
                          </span>
                          <h2 className="mt-2 text-2xl sm:text-3xl font-display font-bold sphera-ink mb-3 group-hover:text-emerald-700 transition-colors leading-snug">
                            {featuredPost.title}
                          </h2>
                          <p className="sphera-ink-muted text-sm sm:text-base leading-relaxed line-clamp-3">
                            {featuredPost.excerpt}
                          </p>
                        </div>
                        <div className="mt-6 pt-4 border-t border-black/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs font-mono sphera-ink-muted">
                          <div className="flex items-center gap-4">
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5" /> {featuredPost.date}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" /> {featuredPost.readTime}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 font-sans font-semibold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
                            {t('list.readArticle')} <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                    </Link>
                  </motion.div>

                  <div className="lg:col-span-5 flex flex-col justify-between">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-4">
                      {t('list.alsoRead')}
                    </p>
                    <div className="flex-1 flex flex-col gap-5">
                      {secondaryPicks.map((post, idx) => (
                        <motion.div
                          key={post.id}
                          initial={{ opacity: 0, y: 16 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.5,
                            delay: 0.18 + idx * 0.08,
                            ease: EDITORIAL_EASE,
                          }}
                          className="flex-1 flex"
                        >
                          <Link
                            to={`/blogs/${post.slug}`}
                            className="sphera-paper-card sphera-panel-lift group rounded-3xl overflow-hidden flex flex-col sm:flex-row lg:flex-col w-full"
                          >
                            <div className="aspect-[16/9] sm:w-44 sm:aspect-auto lg:w-full lg:h-40 overflow-hidden relative shrink-0 bg-[#121619]">
                              <img
                                src={post.imageUrl}
                                alt={post.title}
                                loading="lazy"
                                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                              />
                            </div>
                            <div className="p-5 flex flex-col justify-between flex-1">
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                                    {post.category}
                                  </span>
                                  <span className="font-mono text-[10px] sphera-ink-muted">
                                    {post.readTime}
                                  </span>
                                </div>
                                <h3 className="font-display text-lg font-bold sphera-ink group-hover:text-emerald-700 transition-colors leading-snug line-clamp-2">
                                  {post.title}
                                </h3>
                              </div>
                              <div className="mt-3 pt-3 border-t border-black/[0.07] flex items-center justify-between text-xs font-mono sphera-ink-muted">
                                <span>{post.date}</span>
                                <span className="inline-flex items-center gap-1 font-sans font-semibold sphera-ink group-hover:text-emerald-700 transition-colors">
                                  {t('list.readArticle')}
                                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                                </span>
                              </div>
                            </div>
                          </Link>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* ── ACT II: Obsidian Visual Editorial Index (Large Showcased Photography!) ── */}
          <section className="sphera-stage-dark py-16 sm:py-20 md:py-28">
            <div className="container mx-auto px-4 sm:px-6 max-w-6xl">
              {/* Structured Unified Control Header */}
              <div className="flex flex-col gap-5 mb-12">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-2">
                      {t('list.archiveEyebrow')}
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                      {t('list.articlesCount', { count: filteredPosts.length })}
                    </h2>
                  </div>

                  {/* Sleek Search Field */}
                  <div className="relative w-full sm:w-80">
                    <MagnifyingGlass className="w-4 h-4 text-sphera-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('list.searchPlaceholder')}
                      className="w-full rounded-xl border border-white/[0.1] bg-[#0f1316] pl-10 pr-9 py-2.5 text-sm text-white placeholder:text-sphera-text-muted focus:outline-none focus:border-sphera-green/60 transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-sphera-text-muted hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Clean Horizontal Category Pill Rail */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {categories.map((cat) => {
                    const active = activeCategory === cat
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCategory(cat)}
                        className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'text-black'
                            : 'bg-white/[0.03] border border-white/[0.09] text-sphera-text-muted hover:text-white hover:border-sphera-green/40'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="blog-cat-pill"
                            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                            className="absolute inset-0 rounded-full bg-sphera-green"
                          />
                        )}
                        <span className="relative z-10">
                          {cat === 'Tous' ? t('list.allCategory') : cat}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Large-Image Editorial Feature Rows (Hairline Magazine Index) */}
              {filteredPosts.length === 0 ? (
                <div className="text-center py-20 border-y border-white/[0.08]">
                  <p className="text-sphera-text-muted text-base">{t('list.emptyCategory')}</p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                  {filteredPosts.map((post, idx) => (
                    <motion.div
                      key={post.id}
                      initial={{ opacity: 0, y: 14 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{ duration: 0.45, delay: Math.min(idx * 0.03, 0.15) }}
                    >
                      <Link
                        to={`/blogs/${post.slug}`}
                        className="group py-7 sm:py-9 grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-center hover:bg-white/[0.02] px-2 sm:px-4 -mx-2 sm:-mx-4 rounded-3xl transition-colors"
                      >
                        {/* Large Showcased Cover Image (Full-width on mobile, 5 cols 16:10 on desktop) */}
                        <div className="md:col-span-5 relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-white/[0.1] group-hover:border-sphera-green/45 bg-[#121619] shadow-[0_20px_50px_-24px_rgba(0,0,0,0.85)] transition-colors">
                          <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/65 to-transparent z-[5] pointer-events-none" />
                          <div className="absolute top-3.5 left-3.5 z-10 flex items-center gap-2">
                            <span className="rounded-full bg-[#090b0d]/85 backdrop-blur-md border border-white/15 px-2.5 py-1 font-mono text-[10px] font-bold text-sphera-green">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="rounded-full bg-[#090b0d]/85 backdrop-blur-md border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-white">
                              {post.category}
                            </span>
                          </div>
                          <img
                            src={post.imageUrl}
                            alt={post.title}
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                          />
                        </div>

                        {/* Editorial Copy Column (7 cols) */}
                        <div className="md:col-span-7 flex flex-col justify-between h-full min-w-0 space-y-4">
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-sphera-text-muted">
                              <span className="inline-flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-sphera-green/80" />
                                {post.date}
                              </span>
                              <span className="text-white/20">·</span>
                              <span className="inline-flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-sphera-green/80" />
                                {post.readTime}
                              </span>
                            </div>

                            <h3 className="font-display text-xl sm:text-2xl md:text-[26px] font-bold text-white group-hover:text-sphera-green transition-colors leading-[1.2] tracking-[-0.015em]">
                              {post.title}
                            </h3>

                            <p className="text-sm sm:text-base text-sphera-text-muted line-clamp-3 leading-relaxed">
                              {post.excerpt}
                            </p>
                          </div>

                          <div className="pt-2 flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-2 text-sm font-semibold text-white group-hover:text-sphera-green transition-colors">
                              <span>{t('list.readArticle')}</span>
                              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                            </span>

                            <span className="w-10 h-10 rounded-full border border-white/[0.12] bg-white/[0.03] group-hover:bg-sphera-green group-hover:border-sphera-green group-hover:text-black text-white flex items-center justify-center shrink-0 transition-all duration-300">
                              <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                            </span>
                          </div>
                        </div>
                      </Link>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </main>

        <SpheraFooter />
      </div>
    </MotionConfig>
  )
}
