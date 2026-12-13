/**
 * CampusSphere Service Worker Push & Notification Click Handler.
 * Imported by the Workbox-generated `sw.js` via `workbox.importScripts`.
 */

self.addEventListener('push', (event) => {
  let payload = {
    title: 'CampusSphere',
    body: 'Nouvelle activité sur votre campus.',
    url: '/notifications',
    tag: 'campus-alert',
    icon: '/web-app-manifest-192x192.png',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || '/web-app-manifest-192x192.png',
      badge: '/favicon-96x96.png',
      tag: payload.tag || 'campus-alert',
      renotify: true,
      data: {
        url: payload.url || '/notifications',
      },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/notifications';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          try {
            const clientUrl = new URL(client.url);
            if (clientUrl.origin === self.location.origin) {
              if ('navigate' in client) {
                client.navigate(targetUrl);
              }
              return client.focus();
            }
          } catch {
            // Fall through to openWindow
          }
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
