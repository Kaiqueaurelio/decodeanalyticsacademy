import type { CapacitorConfig } from '@capacitor/cli';

// App Android instalável (APK) da Decode Analytics Academy.
// Produção: conteúdo empacotado do build do Vite (webDir dist), sem depender
// de carregar o site dentro do app. Atualização da interface é OTA
// auto-hospedado (ver src/lib/native-app.ts e docs/ANDROID_BUILD.md).
// Hot-reload de dev: CAPACITOR_ENV=dev usa o servidor local do Vite (8080).
const isDev = process.env.CAPACITOR_ENV === 'dev';

const config: CapacitorConfig = {
  appId: 'com.decodeanalytics.academy',
  appName: 'Decode Analytics Academy',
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
    // OTA manual e auto-hospedado: nada de serviço pago. O app consulta o
    // manifesto no domínio oficial e baixa o bundle novo (native-app.ts).
    CapacitorUpdater: {
      autoUpdate: 'off',
      appReadyTimeout: 10000,
    },
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
