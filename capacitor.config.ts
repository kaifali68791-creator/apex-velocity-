import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kaif.apexvelocity',
  appName: 'Apex Velocity',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0B0E14',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
