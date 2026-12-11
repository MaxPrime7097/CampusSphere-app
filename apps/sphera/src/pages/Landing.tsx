import React from 'react'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { MotionConfig } from 'motion/react'
import { SpheraHeader } from '../components/layout/SpheraHeader'
import { SpheraFooter } from '../components/layout/SpheraFooter'
import { Hero } from '../components/landing/Hero'
import { HowItWorks } from '../components/landing/HowItWorks'
import { Features } from '../components/landing/Features'
import { SpheraLiveSection } from '../components/landing/SpheraLiveSection'
import { MobileAppSection } from '../components/landing/MobileAppSection'
import { SocialProof } from '../components/landing/SocialProof'
import { CampusSphereSection } from '../components/landing/CampusSphereSection'
import { FAQ } from '../components/landing/FAQ'

export default function Landing() {
  const { t } = useTranslation('landing')

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col min-h-screen bg-[#090b0d] font-sans selection:bg-sphera-green/30">
        <Helmet>
          <title>{t('seo.title')}</title>
          <meta name="description" content={t('seo.description')} />
          <link rel="canonical" href="https://sphera.campussphere.app/" />
          <meta property="og:type" content="website" />
          <meta property="og:url" content="https://sphera.campussphere.app/" />
          <meta property="og:title" content={t('seo.ogTitle')} />
          <meta property="og:description" content={t('seo.ogDescription')} />
          <meta property="og:image" content="https://sphera.campussphere.app/sphera_preview.png" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={t('seo.ogTitle')} />
          <meta name="twitter:description" content={t('seo.ogDescription')} />
          <meta name="twitter:image" content="https://sphera.campussphere.app/sphera_preview.png" />
        </Helmet>

        <SpheraHeader />

        <main className="flex-1 overflow-x-clip">
          <Hero />
          <HowItWorks />
          <Features />
          <SpheraLiveSection />
          <MobileAppSection />
          <SocialProof />
          <CampusSphereSection />
          <FAQ />
        </main>

        <SpheraFooter />
      </div>
    </MotionConfig>
  )
}
