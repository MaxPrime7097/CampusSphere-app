/**
 * Capacitor configuration for CampusSphere Mobile (Android first, iOS ready).
 *
 * Used by CircleCI (`cimg/android`) and local Gradle builds without requiring Android Studio.
 */

const config = {
  appId: 'app.campussphere.campus',
  appName: 'CampusSphere',
  webDir: 'dist',
  backgroundColor: '#FF9800',
  server: {
    androidScheme: 'https',
    hostname: 'campussphere.app',
    iosScheme: 'capacitor',
    allowNavigation: [
      'campussphere.app',
      'www.campussphere.app',
      'sphera.campussphere.app',
      'api.campussphere.app',
      '*.supabase.co',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 600,
      backgroundColor: '#FF9800',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#FFFFFF',
    },
    Keyboard: {
      resize: 'native',
      resizeOnFullScreen: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
