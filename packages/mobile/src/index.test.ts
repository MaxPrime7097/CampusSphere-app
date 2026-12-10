import { describe, expect, it } from 'vitest';
import { parseIncomingDeepLink } from './index';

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
