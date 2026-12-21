import React, { useEffect, useMemo } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { MotionConfig, motion, useScroll, useSpring } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Clock,
  Sparkle as Sparkles,
} from '@phosphor-icons/react'
import { SpheraHeader } from '../components/layout/SpheraHeader'
import { SpheraFooter } from '../components/layout/SpheraFooter'
import { blogPosts } from '../data/blogs'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

interface TocHeading {
  id: string
  text: string
}

function buildContentWithToc(html: string): { processedHtml: string; headings: TocHeading[] } {
  const headings: TocHeading[] = []
  let idx = 0
  const processedHtml = html.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/gi, (_match, attrs, inner) => {
    const id = `section-${idx++}`
    const plain = String(inner)
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (plain) headings.push({ id, text: plain })
    return `<h2 id="${id}"${attrs}>${inner}</h2>`
  })
  return { processedHtml, headings }
}

export default function BlogDetail() {
  const { t } = useTranslation('blog')
  const params = useParams<{ slug?: string; id?: string }>()
  const identifier = params.slug || params.id

  const { scrollYProgress } = useScroll()
  const readingScale = useSpring(scrollYProgress, { stiffness: 180, damping: 30, restDelta: 0.001 })

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
  }, [identifier])

  const post = blogPosts.find((p) => p.slug === identifier || String(p.id) === identifier)

  const { processedHtml, headings } = useMemo(() => {
    if (!post?.content) return { processedHtml: '', headings: [] }
    return buildContentWithToc(String(post.content))
  }, [post])

  if (!post) {
    return <Navigate to="/blogs" replace />
  }

  const absoluteImageUrl = post.imageUrl.startsWith('http')
    ? post.imageUrl
    : `https://sphera.campussphere.app${post.imageUrl}`

  const relatedPosts = blogPosts.filter((p) => p.id !== post.id).slice(0, 3)

  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `https://sphera.campussphere.app/blogs/${post.slug}`,
    },
    headline: post.title,
    description: post.excerpt,
    image: [absoluteImageUrl],
    datePublished: post.isoDate || '2026-09-12T08:00:00+01:00',
    dateModified: post.isoDate || '2026-09-12T08:00:00+01:00',
    author: {
      '@type': 'Organization',
      name: 'Sphera by CampusSphere',
      url: 'https://sphera.campussphere.app',
    },
    publisher: {
      '@type': 'Organization',
      name: 'CampusSphere',
      logo: {
        '@type': 'ImageObject',
        url: 'https://sphera.campussphere.app/sphera_logo.svg',
      },
    },
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col min-h-screen bg-[#090b0d] font-sans selection:bg-sphera-green/30">
        <Helmet>
          <title>{`${post.title} | Blog Sphera`}</title>
          <meta name="description" content={post.excerpt} />
          <link rel="canonical" href={`https://sphera.campussphere.app/blogs/${post.slug}`} />

          <meta property="og:type" content="article" />
          <meta property="og:url" content={`https://sphera.campussphere.app/blogs/${post.slug}`} />
          <meta property="og:title" content={`${post.title} | Blog Sphera`} />
          <meta property="og:description" content={post.excerpt} />
          <meta property="og:image" content={absoluteImageUrl} />

          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:url" content={`https://sphera.campussphere.app/blogs/${post.slug}`} />
          <meta name="twitter:title" content={`${post.title} | Blog Sphera`} />
          <meta name="twitter:description" content={post.excerpt} />
          <meta name="twitter:image" content={absoluteImageUrl} />

          <script type="application/ld+json">{JSON.stringify(articleJsonLd)}</script>
        </Helmet>

        {/* Razor-thin Reading Progress Bar */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX: readingScale, transformOrigin: '0% 50%' }}
          className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-sphera-green via-emerald-300 to-green-400 z-[60] pointer-events-none"
        />

        <SpheraHeader />

        <main className="flex-1 overflow-x-clip">
          {/* ── ACT I: Obsidian Editorial Article Cover ── */}
          <section className="sphera-stage-dark pt-12 pb-16 md:pt-16 md:pb-20 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[760px] h-[360px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.12)_0%,transparent_72%)] blur-3xl"
            />
            <div className="container mx-auto px-4 sm:px-6 max-w-4xl relative z-10">
              <Link
                to="/blogs"
                className="inline-flex items-center gap-2 text-sphera-text-muted hover:text-white transition-colors mb-8 text-xs font-mono uppercase tracking-wider"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-sphera-green" /> {t('detail.back')}
              </Link>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
              >
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono mb-5">
                  <span className="text-sphera-green uppercase tracking-[0.18em] font-semibold">
                    {post.category}
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="inline-flex items-center gap-1.5 text-sphera-text-muted">
                    <Calendar className="w-3.5 h-3.5" />
                    {post.date}
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="inline-flex items-center gap-1.5 text-sphera-text-muted">
                    <Clock className="w-3.5 h-3.5" />
                    {post.readTime}
                  </span>
                </div>

                <h1 className="text-3xl sm:text-4xl md:text-5xl font-display font-bold tracking-[-0.03em] text-white mb-6 leading-[1.08]">
                  {post.title}
                </h1>

                <p className="text-base sm:text-lg text-sphera-text-muted leading-relaxed max-w-2xl mb-10">
                  {post.excerpt}
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.6, delay: 0.1, ease: EDITORIAL_EASE }}
                className="w-full h-64 sm:h-80 md:h-[420px] rounded-3xl overflow-hidden border border-white/[0.1] shadow-[0_32px_80px_-28px_rgba(0,0,0,0.85)]"
              >
                <img
                  src={post.imageUrl}
                  alt={post.title}
                  className="w-full h-full object-cover"
                />
              </motion.div>
            </div>
          </section>

          {/* ── ACT II: Warm Ivory Paper Reading Surface + Sticky Table of Contents ── */}
          <section className="sphera-stage-paper py-16 md:py-24">
            <div className="container mx-auto px-4 sm:px-6 max-w-6xl">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                {/* Sticky Table of Contents (Desktop) */}
                {headings.length > 0 && (
                  <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24 space-y-6">
                    <div>
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 mb-4">
                        {t('detail.tocTitle')}
                      </p>
                      <nav className="space-y-2.5 border-l border-black/12 pl-4">
                        {headings.map((h) => (
                          <a
                            key={h.id}
                            href={`#${h.id}`}
                            className="block text-xs font-medium sphera-ink-muted hover:text-emerald-700 transition-colors leading-snug"
                          >
                            {h.text}
                          </a>
                        ))}
                      </nav>
                    </div>

                    <div className="sphera-paper-card rounded-2xl p-4 space-y-3">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 font-semibold inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" weight="fill" /> Sphera
                      </p>
                      <p className="text-xs sphera-ink font-semibold leading-snug">
                        {t('detail.cta.title')}
                      </p>
                      <Link
                        to="/register"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
                      >
                        {t('detail.cta.button')} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </aside>
                )}

                {/* Magazine Prose Column */}
                <article
                  className={
                    headings.length > 0
                      ? 'lg:col-span-9 max-w-[70ch]'
                      : 'lg:col-span-10 lg:col-start-2 max-w-[72ch] mx-auto'
                  }
                >
                  <div
                    className="text-[#232b26] text-[16px] sm:text-[17px] leading-[1.82] space-y-6 break-words
                               [&>h2]:font-display [&>h2]:text-2xl [&>h2]:sm:text-3xl [&>h2]:font-bold [&>h2]:text-[#121513] [&>h2]:tracking-[-0.02em] [&>h2]:mt-12 [&>h2]:mb-5 [&>h2]:scroll-mt-24
                               [&>h3]:font-display [&>h3]:text-xl [&>h3]:font-bold [&>h3]:text-[#121513] [&>h3]:mt-8 [&>h3]:mb-3
                               [&>p]:mb-5
                               [&>ul]:list-disc [&>ul]:pl-5 [&>ul]:sm:pl-6 [&>ul]:mb-6 [&>ul>li]:mb-2 [&>ul>li]:marker:text-emerald-600
                               [&>ol]:list-decimal [&>ol]:pl-5 [&>ol]:sm:pl-6 [&>ol]:mb-6 [&>ol>li]:mb-2 [&>ol>li]:marker:text-emerald-700 [&>ol>li]:marker:font-semibold
                               [&>strong]:text-[#121513] [&>strong]:font-bold
                               [&>blockquote]:border-l-2 [&>blockquote]:border-emerald-600 [&>blockquote]:pl-4 [&>blockquote]:sm:pl-5 [&>blockquote]:italic [&>blockquote]:text-[#35403a]
                               [&>pre]:overflow-x-auto [&>table]:block [&>table]:overflow-x-auto [&_img]:rounded-2xl [&_img]:max-w-full [&_img]:h-auto
                               [&>a]:text-emerald-700 [&>a]:font-semibold [&>a]:underline [&>a]:underline-offset-2"
                    dangerouslySetInnerHTML={{ __html: processedHtml }}
                  />
                </article>
              </div>
            </div>
          </section>

          {/* ── ACT III: Obsidian Conversion Strip + Hairline Related Articles ── */}
          <section className="sphera-stage-dark py-20 md:py-24">
            <div className="container mx-auto px-4 sm:px-6 max-w-5xl">
              {/* Conversion CTA */}
              <div className="mb-16 py-10 px-6 sm:px-10 rounded-3xl bg-gradient-to-br from-[#101c15] via-[#0e1312] to-[#0b0e10] border border-sphera-green/30 relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 right-0 w-72 h-72 bg-sphera-green/12 blur-3xl rounded-full"
                />
                <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-xl">
                    <div className="inline-flex items-center gap-2 text-sphera-green font-mono text-xs font-semibold uppercase tracking-[0.18em]">
                      <Sparkles className="w-3.5 h-3.5" weight="fill" /> {t('detail.cta.badge')}
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-bold text-white font-display tracking-tight">
                      {t('detail.cta.title')}
                    </h3>
                    <p className="text-sphera-text-muted text-sm sm:text-base">
                      {t('detail.cta.description')}
                    </p>
                  </div>
                  <Link
                    to="/register"
                    className="sphera-primary-btn sphera-shimmer-btn inline-flex items-center gap-2 px-7 py-3.5 text-sm shrink-0 group"
                  >
                    <span>{t('detail.cta.button')}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>

              {/* Hairline Related Articles */}
              {relatedPosts.length > 0 && (
                <div>
                  <h3 className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-6 inline-flex items-center gap-2">
                    <BookOpen className="w-4 h-4" /> {t('detail.related.title')}
                  </h3>
                  <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                    {relatedPosts.map((related) => (
                      <Link
                        key={related.id}
                        to={`/blogs/${related.slug}`}
                        className="group py-5 flex items-center justify-between gap-4 hover:bg-white/[0.02] px-3 -mx-3 rounded-xl transition-colors"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-sphera-green/90 block mb-1">
                            {related.category} · {related.readTime}
                          </span>
                          <h4 className="font-display font-bold text-white text-base sm:text-lg group-hover:text-sphera-green transition-colors line-clamp-2">
                            {related.title}
                          </h4>
                        </div>
                        <span className="w-9 h-9 rounded-full border border-white/[0.1] bg-white/[0.03] group-hover:bg-sphera-green group-hover:text-black text-white flex items-center justify-center shrink-0 transition-all">
                          <ArrowUpRight className="w-4 h-4" />
                        </span>
                      </Link>
                    ))}
                  </div>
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
