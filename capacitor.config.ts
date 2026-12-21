import type { CapacitorConfig } from '@capacitor/cli';

// Hot-reload no servidor local de dev (Vite na porta 8080).
// Para gerar o .aab de produção, mantenha CAPACITOR_ENV != 'dev' (padrão).
// Veja ANDROID_BUILD.md para o passo-a-passo completo.
const isDev = process.env.CAPACITOR_ENV === 'dev';

const config: CapacitorConfig = {
  appId: 'com.decodeanalytics.academy',
  appName: 'Decode Academy',
  webDir: 'dist',
  ...(isDev
    ? {
        server: {
          url: process.env.CAPACITOR_DEV_URL || 'http://localhost:8080',
          cleartext: true,
        },
      }
    : {}),
  plugins: {
    PrivacyScreen: {
      enable: true,
      imageName: 'PrivacyScreen',
      preventScreenshots: true,
    },
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
