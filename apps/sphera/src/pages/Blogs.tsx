import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { MotionConfig, motion } from 'motion/react'
import { ArrowRight, Calendar, Clock, Sparkle as Sparkles } from '@phosphor-icons/react'
import { SpheraHeader } from '../components/layout/SpheraHeader'
import { SpheraFooter } from '../components/layout/SpheraFooter'
import { blogPosts } from '../data/blogs'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export default function Blogs(): JSX.Element {
  const { t } = useTranslation('blog')
  const [activeCategory, setActiveCategory] = useState<string>('Tous')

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

  const filteredPosts = useMemo(() => {
    if (activeCategory === 'Tous') {
      return blogPosts.filter((p) => p.id !== featuredPost?.id)
    }
    return blogPosts.filter((p) => p.category === activeCategory)
  }, [activeCategory, featuredPost])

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
          {/* ── Editorial Magazine Hero + Featured Story on Warm Ivory Paper ── */}
          <section className="sphera-stage-paper pt-16 pb-20 md:pt-24 md:pb-24 relative overflow-hidden">
            <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
              <div className="max-w-2xl mb-12">
                <motion.p
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
                  className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-3"
                >
                  {t('list.eyebrow')}
                </motion.p>
                <motion.h1
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.05, ease: EDITORIAL_EASE }}
                  className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-[-0.035em] sphera-ink mb-4 leading-[1.05]"
                >
                  {t('list.title')}
                </motion.h1>
                <motion.p
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.1, ease: EDITORIAL_EASE }}
                  className="text-base sm:text-lg sphera-ink-muted leading-relaxed"
                >
                  {t('list.subtitle')}
                </motion.p>
              </div>

              {/* Magazine Featured Article */}
              {featuredPost && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.14, ease: EDITORIAL_EASE }}
                >
                  <Link
                    to={`/blogs/${featuredPost.slug}`}
                    className="sphera-paper-card sphera-panel-lift group block rounded-3xl overflow-hidden"
                  >
                    <div className="grid md:grid-cols-12">
                      <div className="md:col-span-6 h-64 md:h-auto overflow-hidden relative">
                        <div className="absolute top-4 left-4 z-10 inline-flex items-center gap-1.5 bg-[#111513] text-sphera-green text-xs font-bold px-3.5 py-1.5 rounded-full shadow-lg">
                          <Sparkles className="w-3.5 h-3.5" weight="fill" /> {t('list.featured')}
                        </div>
                        <img
                          src={featuredPost.imageUrl}
                          alt={featuredPost.title}
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      </div>
                      <div className="md:col-span-6 p-7 sm:p-10 flex flex-col justify-center">
                        <div className="font-mono text-xs font-semibold text-emerald-700 uppercase tracking-wider mb-3">
                          {featuredPost.category}
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-display font-bold sphera-ink mb-4 group-hover:text-emerald-700 transition-colors leading-snug">
                          {featuredPost.title}
                        </h2>
                        <p className="sphera-ink-muted text-sm sm:text-base leading-relaxed mb-6 line-clamp-3">
                          {featuredPost.excerpt}
                        </p>
                        <div className="flex items-center gap-4 text-xs sphera-ink-muted font-mono">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" /> {featuredPost.date}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" /> {featuredPost.readTime}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              )}
            </div>
          </section>

          {/* ── Obsidian Filterable Archive Grid ── */}
          <section className="sphera-stage-dark py-16 md:py-24">
            <div className="container mx-auto px-4 sm:px-6 max-w-6xl">
              {/* Tactile Spring Category Filter Bar */}
              <div className="flex flex-wrap items-center gap-2 mb-10">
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

              {/* Articles Grid */}
              {filteredPosts.length === 0 ? (
                <div className="text-center py-20">
                  <p className="text-sphera-text-muted text-lg">{t('list.emptyCategory')}</p>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredPosts.map((post, idx) => (
                    <motion.article
                      key={post.id}
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{ duration: 0.45, delay: (idx % 3) * 0.05, ease: EDITORIAL_EASE }}
                      className="sphera-panel-lift bg-[#0f1215] border border-white/[0.08] rounded-2xl overflow-hidden group hover:border-sphera-green/45 flex flex-col h-full"
                    >
                      <Link
                        to={`/blogs/${post.slug}`}
                        className="h-48 overflow-hidden relative block"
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

                        <h3 className="font-display text-lg font-bold text-white mb-2.5 group-hover:text-sphera-green transition-colors line-clamp-2">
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
