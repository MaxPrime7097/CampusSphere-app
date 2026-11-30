import type { Resource } from 'i18next';
import { setupI18n } from '@cs/i18n';

import commonFr from '@cs/i18n/locales/fr/common.json';
import commonEn from '@cs/i18n/locales/en/common.json';

import authFr from './locales/fr/auth.json';
import authEn from './locales/en/auth.json';

import blogFr from './locales/fr/blog.json';
import blogEn from './locales/en/blog.json';

import landingFr from './locales/fr/landing.json';
import landingEn from './locales/en/landing.json';

import legalFr from './locales/fr/legal.json';
import legalEn from './locales/en/legal.json';

import liveFr from './locales/fr/live.json';
import liveEn from './locales/en/live.json';

import navigationFr from './locales/fr/navigation.json';
import navigationEn from './locales/en/navigation.json';

import pricingFr from './locales/fr/pricing.json';
import pricingEn from './locales/en/pricing.json';

import settingsFr from './locales/fr/settings.json';
import settingsEn from './locales/en/settings.json';

import showcaseFr from './locales/fr/showcase.json';
import showcaseEn from './locales/en/showcase.json';

import studyFr from './locales/fr/study.json';
import studyEn from './locales/en/study.json';

export const resources: Resource = {
  fr: {
    common: commonFr,
    auth: authFr,
    blog: blogFr,
    landing: landingFr,
    legal: legalFr,
    live: liveFr,
    navigation: navigationFr,
    pricing: pricingFr,
    settings: settingsFr,
    showcase: showcaseFr,
    study: studyFr,
  },
  en: {
    common: commonEn,
    auth: authEn,
    blog: blogEn,
    landing: landingEn,
    legal: legalEn,
    live: liveEn,
    navigation: navigationEn,
    pricing: pricingEn,
    settings: settingsEn,
    showcase: showcaseEn,
    study: studyEn,
  },
};

const i18n = setupI18n({
  resources,
  ns: [
    'common',
    'auth',
    'blog',
    'landing',
    'legal',
    'live',
    'navigation',
    'pricing',
    'settings',
    'showcase',
    'study',
  ],
});

export default i18n;
