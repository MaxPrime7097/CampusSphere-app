import type { Resource } from 'i18next';
import { setupI18n } from '@cs/i18n';

import commonFr from '@cs/i18n/locales/fr/common.json';
import commonEn from '@cs/i18n/locales/en/common.json';

import navigationFr from './locales/fr/navigation.json';
import navigationEn from './locales/en/navigation.json';

import settingsFr from './locales/fr/settings.json';
import settingsEn from './locales/en/settings.json';

import messagesFr from './locales/fr/messages.json';
import messagesEn from './locales/en/messages.json';

import resourcesFr from './locales/fr/resources.json';
import resourcesEn from './locales/en/resources.json';

import feedFr from './locales/fr/feed.json';
import feedEn from './locales/en/feed.json';

import spheresFr from './locales/fr/spheres.json';
import spheresEn from './locales/en/spheres.json';

import eventsFr from './locales/fr/events.json';
import eventsEn from './locales/en/events.json';

import authFr from './locales/fr/auth.json';
import authEn from './locales/en/auth.json';

import notificationsFr from './locales/fr/notifications.json';
import notificationsEn from './locales/en/notifications.json';

import connectionsFr from './locales/fr/connections.json';
import connectionsEn from './locales/en/connections.json';

import profileFr from './locales/fr/profile.json';
import profileEn from './locales/en/profile.json';

import publicFr from './locales/fr/public.json';
import publicEn from './locales/en/public.json';

import policiesFr from './locales/fr/policies.json';
import policiesEn from './locales/en/policies.json';

export const resources: Resource = {
  fr: {
    common: commonFr,
    navigation: navigationFr,
    settings: settingsFr,
    messages: messagesFr,
    resources: resourcesFr,
    feed: feedFr,
    spheres: spheresFr,
    events: eventsFr,
    auth: authFr,
    notifications: notificationsFr,
    connections: connectionsFr,
    profile: profileFr,
    public: publicFr,
    policies: policiesFr,
  },
  en: {
    common: commonEn,
    navigation: navigationEn,
    settings: settingsEn,
    messages: messagesEn,
    resources: resourcesEn,
    feed: feedEn,
    spheres: spheresEn,
    events: eventsEn,
    auth: authEn,
    notifications: notificationsEn,
    connections: connectionsEn,
    profile: profileEn,
    public: publicEn,
    policies: policiesEn,
  },
};

const CAMPUS_NAMESPACES = [
  'common',
  'navigation',
  'settings',
  'messages',
  'resources',
  'feed',
  'spheres',
  'events',
  'auth',
  'notifications',
  'connections',
  'profile',
  'public',
  'policies',
];

const i18n = setupI18n({
  resources,
  fallbackNS: CAMPUS_NAMESPACES,
  ns: CAMPUS_NAMESPACES,
});

export default i18n;
