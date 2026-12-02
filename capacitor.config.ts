import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.hanger.wardrobe',
  appName: 'Hanger',
  webDir: 'dist',
  backgroundColor: '#f5f2ed',
  ios: {
    contentInset: 'never',
    scheme: 'Hanger',
    // Swipe back/forward between pages isn't wanted in an app.
    allowsLinkPreview: false,
  },
  plugins: {
    SplashScreen: { launchShowDuration: 600, launchAutoHide: true, backgroundColor: '#f5f2ed', showSpinner: false },
    LocalNotifications: { presentationOptions: ['banner', 'sound'] },
  },
};

export default config;
