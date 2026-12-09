/**
 * Capacitor configuration for Sphera Mobile (Android first, iOS ready).
 *
 * Used by CircleCI (`cimg/android`) and local Gradle builds without requiring Android Studio.
 */

const config = {
  appId: 'app.campussphere.sphera',
  appName: 'Sphera',
  webDir: 'dist',
  backgroundColor: '#0D0E10',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    allowNavigation: [
      'sphera.campussphere.app',
      'campussphere.app',
      'www.campussphere.app',
      'api.campussphere.app',
      '*.supabase.co',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#0D0E10',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0D0E10',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
