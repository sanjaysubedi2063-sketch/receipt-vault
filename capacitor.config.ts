import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'np.com.sanjaysubedi.vault',
  appName: 'ReceiptVault',
  webDir: 'public',
  server: {
    url: 'https://vault.sanjaysubedi.com.np',
    cleartext: false,
    allowNavigation: [
      'vault.sanjaysubedi.com.np',
      '*.sanjaysubedi.com.np',
      '*.vercel.app',
    ],
  },
};

export default config;
