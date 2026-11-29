import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.crazyfootball.app',
  appName: 'CRAZYFOOTBALL',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  android: {
    allowMixedContent: true
  },
  ios: {
    contentInset: 'never',
    preferredContentMode: 'mobile'
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#050811'
    }
  }
};

export default config;
