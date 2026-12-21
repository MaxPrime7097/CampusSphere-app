import { useCallback, useEffect, useState } from 'react';
import {
  fetchNotificationPrefs,
  fetchVapidKey,
  getActiveWebPushSubscription,
  subscribeBrowserToPush,
  unsubscribeBrowserFromPush,
  updateNotificationPrefs,
  type SpheraNotificationPrefs,
} from '../services/pushNotifications';
import { getPlatformInfo } from '../utils/platform';

export type PushState =
  | 'loading'
  | 'unsupported'
  | 'ios-needs-install'
  | 'server-unconfigured'
  | 'denied'
  | 'prompt'
  | 'subscribed';

const DEFAULT_PREFS: SpheraNotificationPrefs = {
  sphera_study_reminders: true,
  sphera_generation_ready: true,
  sphera_weekly_quota: true,
  system_updates: true,
};

export function usePushNotifications(enabled = true) {
  const [pushState, setPushState] = useState<PushState>('loading');
  const [prefs, setPrefs] = useState<SpheraNotificationPrefs>(DEFAULT_PREFS);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;

    const platform = getPlatformInfo();

    // On iOS, Web Push is ONLY available once the PWA is added to the Home Screen (iOS 16.4+)
    if (platform.os === 'ios' && !platform.isStandalone) {
      setPushState('ios-needs-install');
    } else if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      setPushState('unsupported');
    } else if (Notification.permission === 'denied') {
      setPushState('denied');
    } else {
      try {
        const [vapid, existingSub] = await Promise.all([
          fetchVapidKey().catch(() => ({ public_key: null, web_push_enabled: false, fcm_enabled: false })),
          getActiveWebPushSubscription(),
        ]);
        if (!vapid.web_push_enabled || !vapid.public_key) {
          setPushState('server-unconfigured');
        } else if (existingSub && Notification.permission === 'granted') {
          setPushState('subscribed');
        } else {
          setPushState('prompt');
        }
      } catch {
        setPushState('prompt');
      }
    }

    try {
      const serverPrefs = await fetchNotificationPrefs();
      setPrefs({
        sphera_study_reminders: serverPrefs.sphera_study_reminders ?? true,
        sphera_generation_ready: serverPrefs.sphera_generation_ready ?? true,
        sphera_weekly_quota: serverPrefs.sphera_weekly_quota ?? true,
        system_updates: serverPrefs.system_updates ?? true,
      });
    } catch {
      // Keep defaults if offline or unauthenticated
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const enablePush = useCallback(async (): Promise<boolean> => {
    setIsBusy(true);
    setError(null);
    try {
      await subscribeBrowserToPush();
      setPushState('subscribed');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Activation impossible';
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        setPushState('denied');
      }
      setError(msg);
      return false;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const disablePush = useCallback(async (): Promise<void> => {
    setIsBusy(true);
    setError(null);
    try {
      await unsubscribeBrowserFromPush();
      setPushState('prompt');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Désactivation impossible');
    } finally {
      setIsBusy(false);
    }
  }, []);

  const togglePref = useCallback(
    async (key: keyof SpheraNotificationPrefs) => {
      const nextVal = !prefs[key];
      const prev = prefs;
      setPrefs({ ...prefs, [key]: nextVal });
      try {
        await updateNotificationPrefs({ [key]: nextVal });
      } catch {
        setPrefs(prev);
      }
    },
    [prefs],
  );

  return {
    pushState,
    prefs,
    isBusy,
    error,
    enablePush,
    disablePush,
    togglePref,
    refresh,
  };
}
