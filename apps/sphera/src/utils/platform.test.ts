import { describe, expect, it } from 'vitest';
import { detectInAppBrowser, detectOS, isIOSSafari } from './platform';

describe('platform detection helpers', () => {
  it('detects iOS, iPadOS, Android, and desktop user agents', () => {
    const iphoneUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
    const ipadDesktopUa =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
    const androidUa =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';
    const desktopUa =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

    expect(detectOS(iphoneUa, 5)).toBe('ios');
    expect(detectOS(ipadDesktopUa, 5)).toBe('ios');
    expect(detectOS(ipadDesktopUa, 0)).toBe('desktop');
    expect(detectOS(androidUa, 5)).toBe('android');
    expect(detectOS(desktopUa, 0)).toBe('desktop');
  });

  it('detects common social In-App Browsers (TikTok, Instagram, Snapchat, Facebook, WhatsApp)', () => {
    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 BytedanceWebview/d8a21c6',
      ),
    ).toBe('TikTok');
    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 310.0.0.18.109',
      ),
    ).toBe('Instagram');
    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 Snapchat12.50.0.41',
      ),
    ).toBe('Snapchat');
    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 [FBAN/FBIOS;FBAV/440.0.0]',
      ),
    ).toBe('Facebook');
    expect(
      detectInAppBrowser(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36',
      ),
    ).toBeNull();
  });

  it('distinguishes genuine iOS Safari from Chrome iOS and in-app webviews', () => {
    const safariUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
    const chromeIosUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1';
    const instagramIosUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 310.0.0';

    expect(isIOSSafari(safariUa, 5)).toBe(true);
    expect(isIOSSafari(chromeIosUa, 5)).toBe(false);
    expect(isIOSSafari(instagramIosUa, 5)).toBe(false);
  });
});
