import React, { useCallback, useEffect, useRef, useState } from 'react'

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode
  spotlightColor?: string
}

/**
 * 21st.dev / Linear-style cursor-tracking spotlight card.
 * Updates CSS custom properties directly on the DOM node (zero React re-renders on mousemove).
 */
export function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(34, 197, 94, 0.16)',
  onMouseMove,
  ...props
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const el = cardRef.current
      if (el) {
        const rect = el.getBoundingClientRect()
        el.style.setProperty('--spot-x', `${event.clientX - rect.left}px`)
        el.style.setProperty('--spot-y', `${event.clientY - rect.top}px`)
      }
      onMouseMove?.(event)
    },
    [onMouseMove],
  )

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      style={{ '--spot-color': spotlightColor } as React.CSSProperties}
      className={`sphera-spotlight-card relative overflow-hidden ${className}`}
      {...props}
    >
      <div aria-hidden="true" className="sphera-spotlight-glow pointer-events-none absolute inset-0" />
      {children}
    </div>
  )
}

interface BorderBeamProps {
  className?: string
}

/**
 * Subtle sweeping emerald light beam along a container's perimeter.
 */
export function BorderBeam({ className = '' }: BorderBeamProps) {
  return (
    <div
      aria-hidden="true"
      className={`sphera-border-beam pointer-events-none absolute inset-0 rounded-[inherit] ${className}`}
    />
  )
}

interface ScrollPerspectiveStageProps {
  children: React.ReactNode
  className?: string
}

/**
 * Apple / Linear-inspired scroll-linked 3D perspective stage.
 * Gently tilts the hero mockup backward on initial load and straightens it smoothly as the user scrolls.
 */
export function ScrollPerspectiveStage({ children, className = '' }: ScrollPerspectiveStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setProgress(1)
      return
    }

    let rafId = 0
    const compute = () => {
      const el = containerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight || 800
      // Start straightening as the top of the mockup approaches upper third of viewport
      const start = vh * 0.85
      const end = vh * 0.2
      const raw = (start - rect.top) / (start - end)
      const clamped = Math.max(0, Math.min(1, raw))
      setProgress(clamped)
    }

    const onScroll = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        compute()
      })
    }

    compute()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  const rotateX = (1 - progress) * 8.5
  const scale = 0.96 + progress * 0.04
  const translateY = (1 - progress) * 14

  return (
    <div ref={containerRef} className={`[perspective:1600px] ${className}`}>
      <div
        style={{
          transform: `translate3d(0, ${translateY.toFixed(1)}px, 0) rotateX(${rotateX.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
          transformOrigin: '50% 100%',
        }}
        className="will-change-transform transition-transform duration-150 ease-out"
      >
        {children}
      </div>
    </div>
  )
}

interface InfiniteMarqueeProps {
  items: string[]
  className?: string
  reverse?: boolean
}

/**
 * Pure-CSS infinite marquee with soft horizontal edge masks and hover pause.
 */
export function InfiniteMarquee({ items, className = '', reverse = false }: InfiniteMarqueeProps) {
  return (
    <div
      className={`sphera-marquee-mask relative flex overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <div
        className={`sphera-marquee-track flex shrink-0 items-center gap-3 pr-3 ${
          reverse ? 'sphera-marquee-reverse' : ''
        }`}
      >
        {items.map((label, idx) => (
          <span
            key={`a-${idx}`}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] px-4 py-1.5 text-xs font-mono text-sphera-text-muted whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-sphera-green/70" />
            {label}
          </span>
        ))}
      </div>
      <div
        className={`sphera-marquee-track flex shrink-0 items-center gap-3 pr-3 ${
          reverse ? 'sphera-marquee-reverse' : ''
        }`}
      >
        {items.map((label, idx) => (
          <span
            key={`b-${idx}`}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] px-4 py-1.5 text-xs font-mono text-sphera-text-muted whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-sphera-green/70" />
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}
