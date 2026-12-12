import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { MotionConfig, motion } from 'motion/react'
import {
  ArrowRight,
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

  // 2 secondary editorial picks beside the featured article on the Magazine Front Page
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
      image: post.imageUrl,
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
          {/* ── ACT I: True Magazine Front Page on Warm Ivory Paper ── */}
          <section className="sphera-stage-paper pt-14 pb-20 md:pt-20 md:pb-24 relative overflow-hidden">
            <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
              {/* Masthead */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 mb-10 border-b border-black/15">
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

              {/* Magazine Split: 1 Hero Feature Left (7 cols) + 2 Pure-Type Picks Right (5 cols) */}
              {featuredPost && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                  {/* Lead Feature Story */}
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
                      <div className="h-64 sm:h-80 overflow-hidden relative">
                        <div className="absolute top-4 left-4 z-10 inline-flex items-center gap-1.5 bg-[#111513] text-sphera-green text-xs font-bold px-3.5 py-1.5 rounded-full shadow-lg">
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
                        <div className="mt-6 pt-4 border-t border-black/[0.08] flex items-center justify-between gap-4 text-xs font-mono sphera-ink-muted">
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

                  {/* Right Column: Pure Typography Editorial Picks */}
                  <div className="lg:col-span-5 flex flex-col justify-between">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-4">
                      {t('list.alsoRead')}
                    </p>
                    <div className="flex-1 flex flex-col divide-y divide-black/12 border-y border-black/12">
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
                            className="group py-6 flex flex-col justify-between w-full"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2.5">
                                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                                  {post.category}
                                </span>
                                <span className="font-mono text-[11px] sphera-ink-muted">
                                  {post.readTime}
                                </span>
                              </div>
                              <h3 className="font-display text-xl sm:text-2xl font-bold sphera-ink group-hover:text-emerald-700 transition-colors leading-snug mb-2.5">
                                {post.title}
                              </h3>
                              <p className="text-sm sphera-ink-muted leading-relaxed line-clamp-2">
                                {post.excerpt}
                              </p>
                            </div>
                            <div className="mt-4 flex items-center justify-between text-xs font-mono sphera-ink-muted">
                              <span>{post.date}</span>
                              <span className="inline-flex items-center gap-1 font-sans font-semibold sphera-ink group-hover:text-emerald-700 transition-colors">
                                {t('list.readArticle')}
                                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                              </span>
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

          {/* ── ACT II: Obsidian Searchable Archive with Rhythmic Editorial Grid ── */}
          <section className="sphera-stage-dark py-16 md:py-24">
            <div className="container mx-auto px-4 sm:px-6 max-w-6xl">
              {/* Search + Spring Category Filters */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 mb-10 pb-6 border-b border-white/[0.08]">
                <div className="flex flex-wrap items-center gap-2">
                  {categories.map((cat) => {
                    const active = activeCategory === cat
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCategory(cat)}
                        className={`relative px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'text-black'
                            : 'bg-white/[0.03] border border-white/[0.09] text-sphera-text-muted hover:text-white hover:border-sphera-green/40'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="blog-cat-pill"
                            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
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

                {/* Instant Search Input */}
                <div className="relative w-full lg:w-80 shrink-0">
                  <MagnifyingGlass className="w-4 h-4 text-sphera-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('list.searchPlaceholder')}
                    className="w-full rounded-full border border-white/[0.1] bg-white/[0.03] pl-10 pr-9 py-2.5 text-sm text-white placeholder:text-sphera-text-muted focus:outline-none focus:border-sphera-green/60 transition-colors"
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

              {/* Articles Grid with Editorial Spotlight Rhythm */}
              {filteredPosts.length === 0 ? (
                <div className="text-center py-20">
                  <p className="text-sphera-text-muted text-lg">{t('list.emptyCategory')}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredPosts.map((post, idx) => {
                    const isWide =
                      activeCategory === 'Tous' && !normalizedQuery && idx > 0 && idx % 5 === 0
                    return (
                      <motion.article
                        key={post.id}
                        initial={{ opacity: 0, y: 18 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.15 }}
                        transition={{
                          duration: 0.45,
                          delay: (idx % 3) * 0.05,
                          ease: EDITORIAL_EASE,
                        }}
                        className={`sphera-panel-lift bg-[#0f1215] border border-white/[0.08] rounded-2xl overflow-hidden group hover:border-sphera-green/45 flex flex-col h-full ${
                          isWide ? 'lg:col-span-2 lg:flex-row' : ''
                        }`}
                      >
                        <Link
                          to={`/blogs/${post.slug}`}
                          className={`overflow-hidden relative block shrink-0 ${
                            isWide ? 'h-56 lg:h-auto lg:w-[46%]' : 'h-48'
                          }`}
                        >
                          <div className="absolute top-3.5 left-3.5 z-10 bg-black/75 backdrop-blur-md border border-white/10 text-white text-[11px] font-mono px-2.5 py-1 rounded-full">
                            {post.category}
                          </div>
                          <img
                            src={post.imageUrl}
                            alt={post.title}
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        </Link>

                        <div className="p-6 flex flex-col flex-1">
                          <div className="flex items-center gap-4 text-xs font-mono text-sphera-text-muted mb-3">
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5" />
                              {post.date}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" />
                              {post.readTime}
                            </span>
                          </div>

                          <h3
                            className={`font-display font-bold text-white mb-2.5 group-hover:text-sphera-green transition-colors line-clamp-2 ${
                              isWide ? 'text-xl sm:text-2xl' : 'text-lg'
                            }`}
                          >
                            <Link to={`/blogs/${post.slug}`}>{post.title}</Link>
                          </h3>

                          <p className="text-sphera-text-muted text-sm mb-6 line-clamp-3 flex-1 leading-relaxed">
                            {post.excerpt}
                          </p>

                          <Link
                            to={`/blogs/${post.slug}`}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-white group-hover:text-sphera-green transition-colors mt-auto"
                          >
                            <span>{t('list.readArticle')}</span>
                            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                          </Link>
                        </div>
                      </motion.article>
                    )
                  })}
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
