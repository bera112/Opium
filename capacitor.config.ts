import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.opium.wardrobe',
  appName: 'Opium',
  webDir: 'dist',
  backgroundColor: '#f6f3ee',
  ios: {
    contentInset: 'never',
    scheme: 'Opium',
  },
};

export default config;
