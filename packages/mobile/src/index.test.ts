import { describe, expect, it, vi } from 'vitest';
import { parseIncomingDeepLink, subscribeNativeAppEvents } from './index';

describe('@cs/mobile parseIncomingDeepLink', () => {
  it('parses HTTPS App Links and extracts sso_code cleanly', () => {
    const parsed = parseIncomingDeepLink(
      'https://sphera.campussphere.app/open-resource?resource_id=42&sso_code=abc123xyz',
    );
    expect(parsed).toEqual({
      path: '/open-resource?resource_id=42',
      ssoCode: 'abc123xyz',
    });
  });

  it('parses Sphera Live deep links without sso_code', () => {
    const parsed = parseIncomingDeepLink(
      'https://sphera.campussphere.app/live/join?code=9482',
    );
    expect(parsed).toEqual({
      path: '/live/join?code=9482',
      ssoCode: null,
    });
  });

  it('parses custom sphera:// auth callback scheme with next redirect', () => {
    const parsed = parseIncomingDeepLink(
      'sphera://auth/callback?sso_code=tok_999&next=%2Fplan',
    );
    expect(parsed).toEqual({
      path: '/plan',
      ssoCode: 'tok_999',
    });
  });

  it('parses custom sphera:// deep route scheme', () => {
    const parsed = parseIncomingDeepLink('sphera://sessions/ab12cd34');
    expect(parsed).toEqual({
      path: '/sessions/ab12cd34',
      ssoCode: null,
    });
  });

  it('rejects untrusted external hosts', () => {
    expect(parseIncomingDeepLink('https://evil.example.com/phish?sso_code=123')).toBeNull();
    expect(parseIncomingDeepLink('not-a-url')).toBeNull();
  });
});

describe('@cs/mobile subscribeNativeAppEvents', () => {
  it('cleans up cleanly when Capacitor plugin addListener returns a synchronous handle (not a Promise)', () => {
    const removeSpy = vi.fn();
    const fakeWindow = {
      location: { protocol: 'https:' },
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        Plugins: {
          App: {
            addListener: vi.fn(() => ({ remove: removeSpy })),
            getLaunchUrl: vi.fn(() => undefined),
          },
        },
      },
    };
    const prevWindow = (globalThis as any).window;
    (globalThis as any).window = fakeWindow;
    try {
      const unsubscribe = subscribeNativeAppEvents({
        onUrlOpen: () => {},
        onBackButton: () => {},
      });
      expect(() => unsubscribe()).not.toThrow();
    } finally {
      (globalThis as any).window = prevWindow;
    }
  });
});
